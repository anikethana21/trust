import { GoogleGenAI } from '@google/genai';
import { getSupabaseAdmin } from './supabase';

const GEMINI_TEXT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'] as const;

function getGemini(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: string,
  jsonMode = false
): Promise<string> {
  let lastError: unknown;
  for (const model of GEMINI_TEXT_MODELS) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents,
        ...(jsonMode ? { config: { responseMimeType: 'application/json' } } : {})
      });
      if (res.text) return res.text;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('All Gemini models failed');
}

export async function embedText(text: string): Promise<number[] | null> {
  const ai = getGemini();
  if (!ai) return null;
  try {
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: text,
      config: { outputDimensionality: 768 }
    });
    return res.embeddings?.[0]?.values ?? null;
  } catch {
    return null;
  }
}

export async function indexRagDocument(sourceType: string, sourceId: string, content: string) {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const embedding = await embedText(content);
  if (!embedding) return;
  await sb.from('rag_documents').delete().match({ source_type: sourceType, source_id: sourceId });
  await sb.from('rag_documents').insert({
    source_type: sourceType,
    source_id: sourceId,
    content,
    embedding
  });
}

export async function analyzeTrusteeSubmission(params: {
  rawNotes: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  existingCategories: { id: string; slug: string; name_kn: string; name_en: string }[];
}) {
  const ai = getGemini();

  const deterministicFallback = () => {
    const lower = params.rawNotes.toLowerCase();
    let matched = params.existingCategories[0];
    let createNewCategory: { slug: string; name_kn: string; name_en: string } | null = null;

    if (lower.includes('orphan') || lower.includes('ಅನಾಥ')) {
      createNewCategory = {
        slug: 'orphanage-support',
        name_kn: 'ಅನಾಥಾಶ್ರಮ ಸೇವೆ',
        name_en: 'Orphanage Support'
      };
    } else if (lower.includes('school') || lower.includes('book') || lower.includes('student') || lower.includes('ಶಾಲೆ')) {
      matched = params.existingCategories.find((c) => c.slug === 'education') || matched;
    } else if (lower.includes('health') || lower.includes('eye') || lower.includes('medical') || lower.includes('ಆರೋಗ್ಯ')) {
      matched = params.existingCategories.find((c) => c.slug === 'healthcare') || matched;
    }

    return {
      recommended_category_id: createNewCategory ? null : matched?.id ?? null,
      create_new_category: createNewCategory,
      feature_in_marquee_days: 10,
      impact_count: (() => {
        const m = params.rawNotes.match(/\b(\d{1,6})\b/);
        return m ? Number(m[1]) : null;
      })(),
      title_en: params.rawNotes.slice(0, 72) || 'Trust Community Outreach Update',
      title_kn: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಸೇವಾ ಚಟುವಟಿಕೆ ವರದಿ',
      caption_en: params.rawNotes,
      caption_kn: params.rawNotes,
      diary_excerpt_en: params.rawNotes,
      diary_excerpt_kn: params.rawNotes,
      should_create_diary: params.rawNotes.length > 80
    };
  };

  if (!ai) return deterministicFallback();

  const categoryList = params.existingCategories
    .map((c) => `- id: "${c.id}", slug: "${c.slug}", en: "${c.name_en}", kn: "${c.name_kn}"`)
    .join('\n');

  const prompt = `${TRUST_TRANSLATION_SYSTEM_PROMPT}

A trustee uploaded a ${params.mediaType || 'image'} (${params.mediaUrl || 'none'}) with rough notes:
"${params.rawNotes}"

Existing categories:
${categoryList}

Return ONLY valid JSON with these exact keys:
{
  "recommended_category_id": string | null,
  "create_new_category": { "slug": string, "name_kn": string, "name_en": string } | null,
  "feature_in_marquee_days": 10,
  "impact_count": number | null,
  "title_en": string,
  "title_kn": string,
  "caption_en": string,
  "caption_kn": string,
  "diary_excerpt_en": string,
  "diary_excerpt_kn": string,
  "should_create_diary": boolean
}
Extract impact_count as the number of people/meals/students/seniors helped if mentioned (otherwise null).
If none of the existing categories fit well (e.g., Orphanage Support, Flood Relief, Environmental Drive), set recommended_category_id to null and populate create_new_category.`;

  try {
    const text = await generateWithFallback(ai, prompt, true);
    return JSON.parse(text || '{}');
  } catch {
    return deterministicFallback();
  }
}

export interface PublicSiteContext {
  settings?: {
    trust_address?: string;
    trust_email?: string;
    trust_phone?: string;
    upi_id?: string;
  };
  stats?: { value_text: string; label_en: string; label_kn: string }[];
  categories?: { name_en: string; name_kn: string }[];
  posts?: { title_en: string; title_kn: string; caption_en: string; location?: string }[];
  diary?: { title_en: string; title_kn: string; excerpt_en: string; entry_date?: string }[];
}

export async function answerDonorQuestion(
  question: string,
  lang: 'kn' | 'en',
  liveContext?: PublicSiteContext
) {
  const ai = getGemini();
  const sb = getSupabaseAdmin();

  let contextChunks: string[] = [];
  if (sb && ai) {
    const qEmb = await embedText(question);
    if (qEmb) {
      const { data } = await sb.rpc('match_rag_documents', {
        query_embedding: qEmb,
        match_threshold: 0.45,
        match_count: 5
      });
      if (Array.isArray(data)) {
        contextChunks = data.map((d: { content: string }) => d.content);
      }
    }
  }

  const upi = liveContext?.settings?.upi_id || 'panchajanya@upi';
  const phone = liveContext?.settings?.trust_phone || '+91 99007 34370';
  const email = liveContext?.settings?.trust_email || 'info@panchajanya.org.in';
  const address = liveContext?.settings?.trust_address || 'Gauribidanur, Karnataka - 561208';

  const statsLine = (liveContext?.stats || [])
    .map((s) => `${s.label_en}: ${s.value_text}`)
    .join(', ');
  const recentPostsLine = (liveContext?.posts || [])
    .slice(0, 6)
    .map((p) => `- ${p.title_en} (${p.location || 'Bengaluru'}): ${p.caption_en}`)
    .join('\n');
  const diaryLine = (liveContext?.diary || [])
    .slice(0, 3)
    .map((d) => `- ${d.entry_date || ''}: ${d.title_en} — ${d.excerpt_en}`)
    .join('\n');

  const fallbackAnswer = () => {
    const q = question.toLowerCase();
    if (q.includes('donat') || q.includes('upi') || q.includes('80g') || q.includes('pay') || q.includes('ದಾನ')) {
      return lang === 'kn'
        ? `ನೀವು UPI (${upi}) ಮೂಲಕ ದಾನ ಮಾಡಬಹುದು. ನಮ್ಮ ಸಂಸ್ಥೆಯು 80G ಮತ್ತು 12A ನೋಂದಾಯಿತವಾಗಿದ್ದು, ಟ್ರಸ್ಟಿಗಳ ಪರಿಶೀಲನೆಯ ನಂತರ 80G ರಸೀದಿ ನೀಡಲಾಗುತ್ತದೆ. ಸಂಪರ್ಕ: ${phone} (${email}).`
        : `You can donate directly via UPI (${upi}). Shree Paanchajanya Charitable Trust (R) is 80G & 12A registered; trustees manually verify each transfer and issue an 80G receipt. Contact: ${phone} (${email}).`;
    }
    if (q.includes('stat') || q.includes('impact') || q.includes('how many') || q.includes('meal') || q.includes('student') || q.includes('health')) {
      return lang === 'kn'
        ? `ನಮ್ಮ ಟ್ರಸ್ಟ್‌ನ ಪ್ರಸ್ತುತ ಸೇವಾ ಅಂಕಿಅಂಶಗಳು: ${statsLine || 'ಅನ್ನದಾನ, ಶಿಕ್ಷಣ ಮತ್ತು ಆರೋಗ್ಯ ಸೇವೆಗಳು ನಿರಂತರವಾಗಿ ನಡೆಯುತ್ತಿವೆ'}.`
        : `Here is our live community impact: ${statsLine || 'Ongoing Food Drives, Education Support, and Healthcare Camps across Karnataka'}.`;
    }
    if (q.includes('event') || q.includes('activit') || q.includes('recent') || q.includes('program') || q.includes('diary') || q.includes('ಕಾರ್ಯಕ್ರಮ')) {
      const topTitles = (liveContext?.posts || []).slice(0, 3).map((p) => p.title_en).join(' | ');
      return lang === 'kn'
        ? `ಇತ್ತೀಚಿನ ಸೇವಾ ಚಟುವಟಿಕೆಗಳು: ${topTitles || 'ಅನ್ನದಾನ, ಶಾಲಾ ಕಿಟ್ ವಿತರಣೆ ಮತ್ತು ಉಚಿತ ಆರೋಗ್ಯ ಶಿಬಿರ'}. ವಿಳಾಸ: ${address}.`
        : `Recent verified trust activities include: ${topTitles || 'Sunday Annadana, Rural Learning Kits, and Free Eye & Health Camps'}. Location: ${address}.`;
    }
    return lang === 'kn'
      ? `ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ), ${address}. ಪ್ರಮುಖ ಸೇವೆಗಳು: ${statsLine || 'ಅನ್ನದಾನ, ಶಿಕ್ಷಣ, ಆರೋಗ್ಯ'}. ದೇಣಿಗೆಗಾಗಿ UPI: ${upi} · ಸಂಪರ್ಕ: ${phone}.`
      : `Shree Paanchajanya Charitable Trust (R) (${address}) is an 80G & 12A trust. Live impact: ${statsLine || 'Annadana, Education, Healthcare'}. Donate via UPI: ${upi} or reach us at ${phone}.`;
  };

  if (!ai) return fallbackAnswer();

  const liveSummary = [
    `Address: ${address} | Phone: ${phone} | Email: ${email} | UPI: ${upi}`,
    statsLine ? `Live Impact Stats: ${statsLine}` : '',
    recentPostsLine ? `Recent Activities:\n${recentPostsLine}` : '',
    diaryLine ? `Trust Diary:\n${diaryLine}` : ''
  ]
    .filter(Boolean)
    .join('\n\n');

  const sys = `You are the helpful donor & visitor assistant for Shree Paanchajanya Charitable Trust (R), Karnataka.
Answer concisely in ${lang === 'kn' ? 'Kannada' : 'English'} using ONLY verified public trust facts below.
If donating: mention UPI ID ${upi}, 80G tax exemption, and manual verification by trustees.

Live Public Trust Data:
${liveSummary}

RAG Knowledge Matches:
${contextChunks.join('\n---\n') || 'None'}`;

  try {
    return await generateWithFallback(ai, `${sys}\n\nVisitor Question: ${question}`);
  } catch {
    return fallbackAnswer();
  }
}

export type AssistEntityType = 'hero' | 'stat' | 'category' | 'post' | 'diary';

function fallbackFillField(
  entityType: AssistEntityType,
  key: string,
  current: Record<string, string>
): string {
  const today = new Date().toISOString().slice(0, 10);
  const enSource =
    current.title_en ||
    current.caption_en ||
    current.body_en ||
    current.excerpt_en ||
    current.hero_title_en ||
    current.hero_desc_en ||
    current.label_en ||
    current.name_en ||
    '';
  const knSource =
    current.title_kn ||
    current.caption_kn ||
    current.body_kn ||
    current.excerpt_kn ||
    current.hero_title_kn ||
    current.hero_desc_kn ||
    current.label_kn ||
    current.name_kn ||
    '';
  const anyText = (enSource || knSource).toLowerCase();

  const matchKannadaLabel = (text: string): string | null => {
    if (text.includes('meal') || text.includes('food') || text.includes('annadana')) return 'ಅನ್ನದಾನ ಸೇವೆ';
    if (text.includes('student') || text.includes('school') || text.includes('edu') || text.includes('book')) return 'ವಿದ್ಯಾದಾನ ಮತ್ತು ಶಿಕ್ಷಣ';
    if (text.includes('health') || text.includes('eye') || text.includes('medical') || text.includes('camp')) return 'ಆರೋಗ್ಯ ಸೇವೆ';
    if (text.includes('volunteer')) return 'ಸ್ವಯಂಸೇವಕರು';
    if (text.includes('orphan')) return 'ಅನಾಥಾಶ್ರಮ ಸೇವೆ';
    if (text.includes('cloth') || text.includes('blanket') || text.includes('winter')) return 'ವಸ್ತ್ರದಾನ ಸೇವೆ';
    if (text.includes('tree') || text.includes('env') || text.includes('clean')) return 'ಪರಿಸರ ಸೇವೆ';
    return null;
  };

  const matchEnglishLabel = (text: string): string | null => {
    if (text.includes('ಅನ್ನದಾನ') || text.includes('ಊಟ')) return 'Food Drives (Annadana)';
    if (text.includes('ವಿದ್ಯಾ') || text.includes('ಶಾಲೆ') || text.includes('ಶಿಕ್ಷಣ')) return 'Education Support';
    if (text.includes('ಆರೋಗ್ಯ') || text.includes('ನೇತ್ರ')) return 'Healthcare Camps';
    if (text.includes('ಸ್ವಯಂಸೇವಕ')) return 'Active Volunteers';
    if (text.includes('ಅನಾಥ')) return 'Orphanage Support';
    return null;
  };

  if (entityType === 'hero') {
    if (key === 'hero_title_en') return enSource ? enSource.slice(0, 72) : 'Serving Communities with Compassion';
    if (key === 'hero_title_kn') return knSource ? knSource.slice(0, 72) : 'ಕರುಣೆ ಮತ್ತು ಸೇವೆಯೊಂದಿಗೆ ಸಮುದಾಯದ ಒಳಿತಿಗಾಗಿ';
    if (key === 'hero_desc_en') {
      return enSource
        ? `${enSource} — Shree Paanchajanya Charitable Trust (R) serves communities across Karnataka with food security, education, and healthcare.`
        : 'Shree Paanchajanya Charitable Trust (R) is dedicated to daily Annadana, student education support, and accessible rural healthcare.';
    }
    if (key === 'hero_desc_kn') {
      return knSource
        ? `${knSource} — ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ) ಅನ್ನದಾನ, ಶಿಕ್ಷಣ ಮತ್ತು ಆರೋಗ್ಯ ಸೇವೆಯಲ್ಲಿ ನಿರತವಾಗಿದೆ.`
        : 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ) ಬಡ ಮಕ್ಕಳ ಶಿಕ್ಷಣ, ಅನ್ನದಾನ ಮತ್ತು ಸಮುದಾಯದ ಆರೋಗ್ಯ ಸೇವೆಗಾಗಿ ಶ್ರಮಿಸುತ್ತಿದೆ.';
    }
    if (key === 'trust_address') return 'Gauribidanur, Karnataka - 561208';
    if (key === 'trust_email') return 'info@panchajanya.org.in';
    if (key === 'trust_phone') return '+91 99007 34370';
    if (key === 'upi_id') return 'panchajanya@upi';
  }

  if (entityType === 'stat') {
    if (key === 'value_text') return '100+';
    if (key === 'label_kn') return matchKannadaLabel(anyText) || (enSource ? `${enSource} ಸೇವೆ` : 'ಸಮುದಾಯ ಸೇವೆ');
    if (key === 'label_en') return matchEnglishLabel(anyText) || knSource || 'Community Impact';
  }

  if (entityType === 'category') {
    if (key === 'name_kn') return matchKannadaLabel(anyText) || (enSource ? `${enSource} ಸೇವೆ` : 'ಸೇವಾ ವಿಭಾಗ');
    if (key === 'name_en') return matchEnglishLabel(anyText) || knSource || 'Community Outreach';
  }

  if (entityType === 'post') {
    if (key === 'location') return 'Bengaluru';
    if (key === 'title_en') {
      const base = current.caption_en || enSource || knSource;
      return base ? base.slice(0, 72) : 'Trust Community Service Update';
    }
    if (key === 'title_kn') {
      const base = current.caption_kn || knSource;
      if (base) return base.slice(0, 72);
      return matchKannadaLabel(anyText)
        ? `ಶ್ರೀ ಪಾಂಚಜನ್ಯ ${matchKannadaLabel(anyText)} ಚಟುವಟಿಕೆ`
        : current.title_en || 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಸೇವಾ ಚಟುವಟಿಕೆ';
    }
    if (key === 'caption_en') {
      const title = current.title_en || enSource || 'Community service drive';
      const loc = current.location || 'Bengaluru';
      return `${title} organized by Shree Paanchajanya Charitable Trust in ${loc} with volunteers and community members.`;
    }
    if (key === 'caption_kn') {
      const title = current.title_kn || knSource || current.title_en || 'ಸೇವಾ ಕಾರ್ಯಕ್ರಮ';
      const loc = current.location || 'Bengaluru';
      return `ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ ವತಿಯಿಂದ ${loc} ನಲ್ಲಿ "${title}" ಸೇವಾ ಕಾರ್ಯಕ್ರಮವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ನಡೆಸಲಾಯಿತು.`;
    }
  }

  if (entityType === 'diary') {
    if (key === 'entry_date') return today;
    if (key === 'title_en') return (current.excerpt_en || current.body_en || knSource || 'Field Diary Reflection').slice(0, 72);
    if (key === 'title_kn') return (current.excerpt_kn || current.body_kn || current.title_en || 'ಟ್ರಸ್ಟ್ ದಿನಚರಿ ಟಿಪ್ಪಣಿ').slice(0, 72);
    if (key === 'excerpt_en') return (current.body_en || current.title_en || 'Reflections from our latest trust community outreach program.').slice(0, 160);
    if (key === 'excerpt_kn') return (current.body_kn || current.title_kn || 'ಇತ್ತೀಚಿನ ಸೇವಾ ಕಾರ್ಯಕ್ರಮದ ಅನುಭವಗಳು ಮತ್ತು ಕ್ಷೇತ್ರ ಟಿಪ್ಪಣಿಗಳು.').slice(0, 160);
    if (key === 'body_en') {
      const t = current.title_en || 'Community Outreach';
      const ex = current.excerpt_en || '';
      return ex ? `${ex} Our trustees and volunteers continue working together to reach more families.` : `${t}: Our trustees and volunteers served the community with dedication and warmth.`;
    }
    if (key === 'body_kn') {
      const t = current.title_kn || current.title_en || 'ಸೇವಾ ಕಾರ್ಯಕ್ರಮ';
      const ex = current.excerpt_kn || '';
      return ex ? `${ex} ನಮ್ಮ ಟ್ರಸ್ಟಿಗಳು ಮತ್ತು ಸ್ವಯಂಸೇವಕರು ಸಮುದಾಯದ ಒಳಿತಿಗಾಗಿ ನಿರಂತರವಾಗಿ ಶ್ರಮಿಸುತ್ತಿದ್ದಾರೆ.` : `${t}: ನಮ್ಮ ಟ್ರಸ್ಟಿಗಳು ಮತ್ತು ಸ್ವಯಂಸೇವಕರು ಸಮುದಾಯದ ಸೇವೆಯಲ್ಲಿ ಉತ್ಸಾಹದಿಂದ ಪಾಲ್ಗೊಂಡರು.`;
    }
  }

  return enSource || knSource || '';
}

export const TRUST_TRANSLATION_SYSTEM_PROMPT = `You are the culturally fluent Kannada-English editorial & translation agent for Shree Paanchajanya Charitable Trust (R) (ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)), Karnataka.

CRITICAL TRANSLATION RULES (Never do stiff literal word-for-word translation):
1. Kannada Style & Cultural Nuance:
   - Write dignified, warm, authentic Karnataka charitable-trust Kannada (formal respectful reporting style: "ವಿತರಿಸಲಾಯಿತು", "ನಡೆಸಲಾಯಿತು", "ಸೇವೆ ಸಲ್ಲಿಸಲಾಯಿತು", "ನೆರವೇರಿಸಲಾಯಿತು").
   - Use established seva terminology instead of literal calques:
     * Food drive / meal distribution -> "ಅನ್ನದಾನ ಸೇವೆ" (not "ಆಹಾರ ಚಾಲನೆ")
     * Education support / school kits -> "ವಿದ್ಯಾದಾನ ಮತ್ತು ಶೈಕ್ಷಣಿಕ ನೆರವು"
     * Eye screening / medical camp -> "ಉಚಿತ ನೇತ್ರ ಮತ್ತು ಆರೋಗ್ಯ ತಪಾಸಣಾ ಶಿಬಿರ"
     * Orphanage support -> "ಅನಾಥಾಶ್ರಮ ಸೇವೆ"
     * Blanket / clothing drive -> "ವಸ್ತ್ರದಾನ / ಕಂಬಳಿ ವಿತರಣಾ ಸೇವೆ"
     * Volunteers -> "ಸ್ವಯಂಸೇವಕರು"
     * Beneficiaries / community members -> "ಫಲಾನುಭವಿಗಳು / ಸಮುದಾಯದ ಬಾಂಧವರು"
   - Understand Kanglish (Kannada written in Roman script, e.g. "Tumakuru school alli 35 kids ge bags kottidivi") and convert cleanly into proper Kannada script AND polished English.
2. English Style:
   - Warm, concise, transparent NGO/donor-friendly English suitable for a public trust diary and 80G portal.
3. Accuracy & Integrity:
   - Preserve ALL numbers (meal counts, student counts, dates, rupee figures), place names (Bengaluru, Rajajinagar, Tumakuru, etc.), and proper nouns verbatim.
   - Never add emojis.`;

export type AssistMode = 'missing' | 'polish' | 'en_to_kn' | 'kn_to_en';

export async function assistMissingFields(params: {
  entityType: AssistEntityType;
  fields: Record<string, string>;
  mode?: AssistMode;
}): Promise<{ fields: Record<string, string>; generatedKeys: string[]; mode: 'ai' | 'smart-fallback' }> {
  const current = { ...params.fields };
  const assistMode: AssistMode = params.mode || 'missing';
  const ignoredKeys = new Set(['media_url', 'media_type', 'category_id', 'impact_count']);

  const targetKeys =
    assistMode === 'en_to_kn'
      ? Object.keys(current).filter((k) => k.endsWith('_kn') || (!k.endsWith('_en') && !ignoredKeys.has(k) && !String(current[k] ?? '').trim()))
      : assistMode === 'kn_to_en'
      ? Object.keys(current).filter((k) => k.endsWith('_en') || (!k.endsWith('_kn') && !ignoredKeys.has(k) && !String(current[k] ?? '').trim()))
      : assistMode === 'polish'
      ? Object.keys(current).filter((k) => !ignoredKeys.has(k) && k !== 'entry_date')
      : Object.keys(current).filter((k) => !ignoredKeys.has(k) && !String(current[k] ?? '').trim());

  if (targetKeys.length === 0) {
    return { fields: current, generatedKeys: [], mode: 'smart-fallback' };
  }

  // Clear stale target-language values when translating cleanly from one language to the other
  const workingSource = { ...current };
  if (assistMode === 'en_to_kn') {
    for (const k of targetKeys) {
      if (k.endsWith('_kn')) workingSource[k] = '';
    }
  } else if (assistMode === 'kn_to_en') {
    for (const k of targetKeys) {
      if (k.endsWith('_en')) workingSource[k] = '';
    }
  }

  const ai = getGemini();
  if (!ai) {
    for (const key of targetKeys) {
      if (assistMode === 'en_to_kn' || assistMode === 'kn_to_en' || !String(current[key] ?? '').trim()) {
        current[key] = fallbackFillField(params.entityType, key, workingSource);
        workingSource[key] = current[key];
      } else if (assistMode === 'polish') {
        current[key] = current[key].trim().replace(/\s+/g, ' ');
      }
    }
    return { fields: current, generatedKeys: targetKeys, mode: 'smart-fallback' };
  }

  const provided = Object.entries(workingSource)
    .filter(([, val]) => String(val ?? '').trim().length > 0)
    .map(([k, val]) => `- ${k}: ${JSON.stringify(val)}`)
    .join('\n');

  const modeInstruction =
    assistMode === 'en_to_kn'
      ? 'Translate and culturally adapt the provided English fields into natural, dignified Karnataka trust Kannada for these target keys:'
      : assistMode === 'kn_to_en'
      ? 'Translate and culturally adapt the provided Kannada (or Kanglish) fields into warm, clear donor-friendly English for these target keys:'
      : assistMode === 'polish'
      ? 'Polish, fix grammar/spelling, and ensure culturally natural bilingual Kannada & English across these keys while preserving all real facts and numbers:'
      : 'Generate culturally natural, accurate values ONLY for these missing keys:';

  const prompt = `${TRUST_TRANSLATION_SYSTEM_PROMPT}

Entity type: "${params.entityType}" (mode: ${assistMode}).
Source fields:
${provided || '(none provided yet)'}

${modeInstruction}
${targetKeys.map((k) => `- "${k}"`).join('\n')}

Additional rules:
- Fields ending in "_kn" MUST be in clear, natural Kannada script.
- Fields ending in "_en" MUST be in clear, warm English.
- If "entry_date" is missing, use YYYY-MM-DD (${new Date().toISOString().slice(0, 10)}).
- If "location" is missing, infer from context or use "Bengaluru".
- If "trust_address", "trust_email", "trust_phone", or "upi_id" are missing, use realistic defaults for Shree Paanchajanya Charitable Trust (Rajajinagar, Bengaluru, info@panchajanya.org.in, +91 98765 43210, panchajanya@upi).
- Return ONLY a valid JSON object containing the target keys.`;

  try {
    const text = await generateWithFallback(ai, prompt, true);
    const parsed = JSON.parse(text || '{}') as Record<string, unknown>;
    const generatedKeys: string[] = [];
    for (const key of targetKeys) {
      const val = parsed[key];
      if (typeof val === 'string' && val.trim()) {
        current[key] = val.trim();
        generatedKeys.push(key);
      } else if (assistMode === 'en_to_kn' || assistMode === 'kn_to_en' || !String(current[key] ?? '').trim()) {
        current[key] = fallbackFillField(params.entityType, key, workingSource);
        generatedKeys.push(key);
      }
    }
    return { fields: current, generatedKeys, mode: 'ai' };
  } catch {
    for (const key of targetKeys) {
      if (assistMode === 'en_to_kn' || assistMode === 'kn_to_en' || !String(current[key] ?? '').trim()) {
        current[key] = fallbackFillField(params.entityType, key, workingSource);
      }
    }
    return { fields: current, generatedKeys: targetKeys, mode: 'smart-fallback' };
  }
}

export async function parseExpenseNaturalLanguage(params: {
  note: string;
  categories: { id: string; name_en: string }[];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const ai = getGemini();

  const fallbackParse = () => {
    const raw = params.note.trim();
    const lower = raw.toLowerCase();
    const amountMatch = raw.match(/(?:rs\.?|inr|₹)?\s*(\d[\d,]*)/i);
    const amount = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : 0;

    let paymentMode = 'UPI';
    if (lower.includes('cash')) paymentMode = 'Cash';
    else if (lower.includes('bank') || lower.includes('neft') || lower.includes('imps') || lower.includes('rtgs')) paymentMode = 'Bank Transfer';
    else if (lower.includes('cheque') || lower.includes('check')) paymentMode = 'Cheque';

    let matchedCat = params.categories[0] || null;
    if (lower.includes('meal') || lower.includes('food') || lower.includes('rice') || lower.includes('annadana') || lower.includes('cater')) {
      matchedCat = params.categories.find((c) => c.name_en.toLowerCase().includes('food')) || matchedCat;
    } else if (lower.includes('school') || lower.includes('book') || lower.includes('student') || lower.includes('kit')) {
      matchedCat = params.categories.find((c) => c.name_en.toLowerCase().includes('edu')) || matchedCat;
    } else if (lower.includes('eye') || lower.includes('medic') || lower.includes('health') || lower.includes('doctor')) {
      matchedCat = params.categories.find((c) => c.name_en.toLowerCase().includes('health')) || matchedCat;
    }

    const vendorMatch = raw.match(/\b(?:to|at|from)\s+([A-Z][A-Za-z0-9 &.'-]{2,40})/);
    return {
      activity_date: today,
      category_id: matchedCat?.id || null,
      category_name: matchedCat?.name_en || 'Trust Operations / Admin',
      activity_title: raw.slice(0, 80) || 'Trust Expense',
      vendor_or_payee: vendorMatch ? vendorMatch[1].trim() : '',
      amount_spent_inr: Number.isFinite(amount) ? amount : 0,
      payment_mode: paymentMode,
      notes: 'Parsed by AI assistant'
    };
  };

  if (!ai) return fallbackParse();

  const catList = params.categories.map((c) => `${c.id}: ${c.name_en}`).join('\n');
  const prompt = `Extract a confidential trust expense record from this trustee note:
"${params.note}"

Available categories:
${catList}
- null: Trust Operations / Admin

Return ONLY valid JSON:
{
  "activity_date": "${today}",
  "category_id": string | null,
  "category_name": string,
  "activity_title": string,
  "vendor_or_payee": string,
  "amount_spent_inr": number,
  "payment_mode": "UPI" | "Bank Transfer" | "Cash" | "Cheque",
  "notes": string
}`;

  try {
    const text = await generateWithFallback(ai, prompt, true);
    return JSON.parse(text || '{}');
  } catch {
    return fallbackParse();
  }
}

export async function summarizeExpensesForTrustees(expenses: {
  category_name: string;
  activity_title: string;
  vendor_or_payee: string;
  amount_spent_inr: number;
  notes: string;
}[]) {
  const total = expenses.reduce((s, r) => s + (Number(r.amount_spent_inr) || 0), 0);
  const byCat = new Map<string, number>();
  for (const r of expenses) {
    byCat.set(r.category_name || 'General', (byCat.get(r.category_name || 'General') || 0) + (Number(r.amount_spent_inr) || 0));
  }
  const topCat = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0];
  const missingVendors = expenses.filter((e) => !String(e.vendor_or_payee || '').trim()).length;

  const ai = getGemini();
  if (!ai) {
    return `Total recorded spending across ${expenses.length} entries is Rs. ${total.toLocaleString('en-IN')}. ${
      topCat ? `Highest category: ${topCat[0]} (Rs. ${topCat[1].toLocaleString('en-IN')}).` : ''
    }${missingVendors > 0 ? ` ${missingVendors} row(s) are missing Vendor/Payee details.` : ' All rows have vendor details.'}`;
  }

  const prompt = `You are the confidential financial assistant for Shree Paanchajanya Charitable Trust trustees.
Give a crisp 2-3 sentence summary (no emojis) of these confidential activity expenses:
Total: Rs. ${total} across ${expenses.length} rows.
Rows: ${JSON.stringify(expenses.slice(0, 30))}
Highlight top spending category and any rows missing vendor or bill notes.`;

  try {
    return await generateWithFallback(ai, prompt);
  } catch {
    return `Total recorded spending across ${expenses.length} entries is Rs. ${total.toLocaleString('en-IN')}.`;
  }
}

export type TrustDocType =
  | 'event_report'
  | '80g_receipt_letter'
  | 'circular_invitation'
  | 'volunteer_appreciation';

export async function draftTrustDocument(params: {
  docType: TrustDocType;
  notes: string;
  langMode: 'en' | 'kn' | 'both';
  trustName?: string;
  address?: string;
  phone?: string;
  email?: string;
}): Promise<{ title: string; content: string; mode: 'ai' | 'smart-fallback' }> {
  const ai = getGemini();
  const org = 'Shree Paanchajanya Charitable Trust (R) / ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)';
  const addr = params.address || 'Gauribidanur, Karnataka - 561208';
  const contact = `${params.phone || '+91 99007 34370'} | ${params.email || 'info@panchajanya.org.in'}`;
  const today = new Date().toISOString().slice(0, 10);

  const fallbackDoc = () => {
    const typeLabels: Record<TrustDocType, { en: string; kn: string }> = {
      event_report: { en: 'Official Event & Seva Report', kn: 'ಅಧಿಕೃತ ಸೇವಾ ಕಾರ್ಯಕ್ರಮ ವರದಿ' },
      '80g_receipt_letter': { en: '80G Donation Acknowledgement Letter', kn: '80G ದೇಣಿಗೆ ಸ್ವೀಕೃತಿ ಪತ್ರ' },
      circular_invitation: { en: 'Official Event Circular & Invitation', kn: 'ಅಧಿಕೃತ ಕಾರ್ಯಕ್ರಮ ಆಮಂತ್ರಣ ಪತ್ರ' },
      volunteer_appreciation: { en: 'Certificate of Seva Appreciation', kn: 'ಸೇವಾ ಪ್ರಶಂಸಾ ಪತ್ರ' }
    };
    const lbl = typeLabels[params.docType];
    const enBlock = `${lbl.en}\nDate: ${today}\n${org}\n${addr} | ${contact}\n\nSubject: ${lbl.en}\n\n${params.notes}\n\nWith gratitude,\nBoard of Trustees\nShree Paanchajanya Charitable Trust (R) (80G & 12A Registered)`;
    const knBlock = `${lbl.kn}\nದಿನಾಂಕ: ${today}\nಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)\n${addr}\n\nವಿಷಯ: ${lbl.kn}\n\n${params.notes}\n\nವಂದನೆಗಳೊಂದಿಗೆ,\nಟ್ರಸ್ಟಿ ಮಂಡಳಿ\nಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)`;
    const content =
      params.langMode === 'en' ? enBlock : params.langMode === 'kn' ? knBlock : `${knBlock}\n\n----------------------------------------\n\n${enBlock}`;
    return { title: lbl.en, content, mode: 'smart-fallback' as const };
  };

  if (!ai) return fallbackDoc();

  const langRule =
    params.langMode === 'en'
      ? 'Write ONLY in formal, warm English.'
      : params.langMode === 'kn'
      ? 'Write ONLY in dignified, culturally natural formal Kannada.'
      : 'Write BOTH a culturally natural Kannada section first, followed by a separator line, and a formal English section.';

  const prompt = `${TRUST_TRANSLATION_SYSTEM_PROMPT}

Draft an official printable trust document of type "${params.docType}".
Organization: ${org}
Address: ${addr}
Contact: ${contact}
Date: ${today}
Trustee Notes / Details:
"${params.notes}"

${langRule}
Include clean plain-text letterhead, subject line, body paragraphs preserving all numbers/names/dates, and trustee sign-off (no markdown hashes, no emojis).
Return ONLY valid JSON:
{
  "title": string,
  "content": string
}`;

  try {
    const text = await generateWithFallback(ai, prompt, true);
    const parsed = JSON.parse(text || '{}');
    if (parsed?.content) {
      return {
        title: String(parsed.title || 'Trust Document'),
        content: String(parsed.content),
        mode: 'ai'
      };
    }
    return fallbackDoc();
  } catch {
    return fallbackDoc();
  }
}
