import { GoogleGenAI } from '@google/genai';
import { getSupabaseAdmin } from './supabase';

function getGemini(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

export async function embedText(text: string): Promise<number[] | null> {
  const ai = getGemini();
  if (!ai) return null;
  try {
    const res = await ai.models.embedContent({
      model: 'text-embedding-004',
      contents: text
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

  // Deterministic fallback when GEMINI_API_KEY is not yet configured
  if (!ai) {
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
      title_en: params.rawNotes.slice(0, 72) || 'Trust Community Outreach Update',
      title_kn: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಸೇವಾ ಚಟುವಟಿಕೆ ವರದಿ',
      caption_en: params.rawNotes,
      caption_kn: params.rawNotes,
      diary_excerpt_en: params.rawNotes,
      diary_excerpt_kn: params.rawNotes,
      should_create_diary: params.rawNotes.length > 80
    };
  }

  const categoryList = params.existingCategories
    .map((c) => `- id: "${c.id}", slug: "${c.slug}", en: "${c.name_en}", kn: "${c.name_kn}"`)
    .join('\n');

  const prompt = `You are the AI organizer for Sri Panchajanya Charitable Trust (Kannada + English).
A trustee uploaded a ${params.mediaType || 'image'} (${params.mediaUrl || 'none'}) with rough notes:
"${params.rawNotes}"

Existing categories:
${categoryList}

Return ONLY valid JSON with these exact keys:
{
  "recommended_category_id": string | null,
  "create_new_category": { "slug": string, "name_kn": string, "name_en": string } | null,
  "feature_in_marquee_days": 10,
  "title_en": string,
  "title_kn": string,
  "caption_en": string,
  "caption_kn": string,
  "diary_excerpt_en": string,
  "diary_excerpt_kn": string,
  "should_create_diary": boolean
}
If none of the existing categories fit well (e.g., Orphanage Support, Flood Relief, Environmental Drive), set recommended_category_id to null and populate create_new_category.`;

  const res = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: { responseMimeType: 'application/json' }
  });

  return JSON.parse(res.text || '{}');
}

export async function answerDonorQuestion(question: string, lang: 'kn' | 'en') {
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

  if (!ai) {
    return lang === 'kn'
      ? 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ) 80G ಮತ್ತು 12A ನೋಂದಾಯಿತ ಸಂಸ್ಥೆಯಾಗಿದೆ. ನೀವು UPI (panchajanya@upi) ಮೂಲಕ ದಾನ ಮಾಡಬಹುದು. ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗಾಗಿ +91 98765 43210 ಸಂಪರ್ಕಿಸಿ.'
      : 'Sri Panchajanya Charitable Trust (R) is an 80G & 12A registered trust serving meals, education, and rural healthcare. You can donate via UPI (panchajanya@upi) or contact +91 98765 43210.';
  }

  const sys = `You are the helpful donor & visitor assistant for Sri Panchajanya Charitable Trust (R), Karnataka.
Answer concisely in ${lang === 'kn' ? 'Kannada' : 'English'} using ONLY verified trust facts below.
If donating: mention UPI ID panchajanya@upi, 80G tax exemption, and manual verification by trustees.

Trust Knowledge Context:
${contextChunks.join('\n---\n') || 'Sri Panchajanya Charitable Trust (R), Rajajinagar Bengaluru. Programs: Annadana (Food Drives), Education Support, Healthcare Camps. 80G & 12A registered.'}`;

  const res = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: `${sys}\n\nVisitor Question: ${question}`
  });

  return res.text || '';
}
