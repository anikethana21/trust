import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedTrustee } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { INITIAL_SITE_DATA, syncAutoStats } from '@/lib/seedData';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const wantsHidden = req.nextUrl.searchParams.get('includeHidden') === '1';
  const trustee = wantsHidden ? await getAuthenticatedTrustee() : null;
  const includeHidden = Boolean(wantsHidden && trustee);

  const sb = getSupabaseAdmin();
  if (!sb) {
    const nowIso = new Date().toISOString();
    const featuredPosts = INITIAL_SITE_DATA.posts.filter(
      (p) => p.featured_until && p.featured_until > nowIso
    );
    return NextResponse.json(
      {
        source: 'seed',
        settings: INITIAL_SITE_DATA.settings,
        stats: INITIAL_SITE_DATA.stats,
        categories: INITIAL_SITE_DATA.categories,
        posts: INITIAL_SITE_DATA.posts,
        featuredPosts,
        diary: INITIAL_SITE_DATA.diary
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const nowIso = new Date().toISOString();
  const catQuery = includeHidden
    ? sb.from('categories').select('*').order('sort_order', { ascending: true })
    : sb.from('categories').select('*').eq('is_visible', true).order('sort_order', { ascending: true });

  const [settingsRes, statsRes, catsRes, postsRes, diaryRes] = await Promise.all([
    sb.from('site_settings').select('*').eq('id', 'main').maybeSingle(),
    sb.from('impact_stats').select('*').order('sort_order', { ascending: true }),
    catQuery,
    sb.from('posts').select('*').order('sort_order', { ascending: true }).order('event_date', { ascending: false }),
    sb.from('diary_entries').select('*').order('entry_date', { ascending: false })
  ]);

  const isInitializedDb = Boolean(settingsRes.data);
  const settings = settingsRes.data || INITIAL_SITE_DATA.settings;
  const rawStats = isInitializedDb
    ? statsRes.data || []
    : statsRes.data?.length
    ? statsRes.data
    : INITIAL_SITE_DATA.stats;
  const categories = isInitializedDb
    ? catsRes.data || []
    : catsRes.data?.length
    ? catsRes.data
    : INITIAL_SITE_DATA.categories;
  const visibleCatIds = new Set(categories.map((c) => c.id));
  const rawPosts = isInitializedDb
    ? postsRes.data || []
    : postsRes.data?.length
    ? postsRes.data
    : INITIAL_SITE_DATA.posts;
  const posts = includeHidden ? rawPosts : rawPosts.filter((p) => visibleCatIds.has(p.category_id));
  const diary = isInitializedDb
    ? diaryRes.data || []
    : diaryRes.data?.length
    ? diaryRes.data
    : INITIAL_SITE_DATA.diary;
  const stats = syncAutoStats(rawStats, posts, categories);

  // 10-day auto-archive rule: only show in top swipe marquee while featured_until > NOW()
  const featuredPosts = posts.filter((p) => p.featured_until && p.featured_until > nowIso);

  return NextResponse.json(
    {
      source: 'supabase',
      settings,
      stats,
      categories,
      posts,
      featuredPosts,
      diary
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
