import { NextRequest, NextResponse } from 'next/server';
import { answerDonorQuestion, type PublicSiteContext } from '@/lib/aiAgent';
import { getSupabaseAdmin } from '@/lib/supabase';
import { INITIAL_SITE_DATA, syncAutoStats } from '@/lib/seedData';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = checkRateLimit(`chat:${ip}`, 25, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Rate limit reached. Please wait ${rate.retryAfterSec}s before asking again.` },
        { status: 429 }
      );
    }

    const { question, lang } = await req.json();
    const cleanedQuestion = typeof question === 'string' ? question.trim().slice(0, 600) : '';
    if (!cleanedQuestion) {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 });
    }

    // Always load trusted public context on the server (prevents prompt-injection via client payload)
    let liveContext: PublicSiteContext;
    const sb = getSupabaseAdmin();
    if (sb) {
      const [settingsRes, statsRes, catsRes, postsRes, diaryRes] = await Promise.all([
        sb.from('site_settings').select('*').eq('id', 'main').maybeSingle(),
        sb.from('impact_stats').select('*').order('sort_order', { ascending: true }),
        sb.from('categories').select('*').eq('is_visible', true).order('sort_order', { ascending: true }),
        sb.from('posts').select('*').order('event_date', { ascending: false }).limit(12),
        sb.from('diary_entries').select('*').order('entry_date', { ascending: false }).limit(4)
      ]);
      const cats = catsRes.data?.length ? catsRes.data : INITIAL_SITE_DATA.categories;
      const visibleIds = new Set(cats.map((c) => c.id));
      const allPosts = postsRes.data?.length ? postsRes.data : INITIAL_SITE_DATA.posts;
      const posts = allPosts.filter((p) => visibleIds.has(p.category_id)).slice(0, 8);
      const rawStats = statsRes.data?.length ? statsRes.data : INITIAL_SITE_DATA.stats;
      liveContext = {
        settings: settingsRes.data || INITIAL_SITE_DATA.settings,
        stats: syncAutoStats(rawStats, posts, cats),
        categories: cats,
        posts,
        diary: diaryRes.data?.length ? diaryRes.data : INITIAL_SITE_DATA.diary
      };
    } else {
      liveContext = {
        settings: INITIAL_SITE_DATA.settings,
        stats: syncAutoStats(INITIAL_SITE_DATA.stats, INITIAL_SITE_DATA.posts, INITIAL_SITE_DATA.categories),
        categories: INITIAL_SITE_DATA.categories,
        posts: INITIAL_SITE_DATA.posts,
        diary: INITIAL_SITE_DATA.diary
      };
    }

    const answer = await answerDonorQuestion(cleanedQuestion, lang === 'en' ? 'en' : 'kn', liveContext);
    return NextResponse.json({ answer });
  } catch {
    return NextResponse.json({ error: 'Chatbot unavailable' }, { status: 500 });
  }
}
