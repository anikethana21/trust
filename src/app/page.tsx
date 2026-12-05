import TrustExperience from '@/components/TrustExperience';
import { getSupabaseAdmin } from '@/lib/supabase';
import { INITIAL_SITE_DATA, syncAutoStats } from '@/lib/seedData';

export const dynamic = 'force-dynamic';

async function loadInitialSiteData() {
  const sb = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  if (!sb) {
    return {
      settings: INITIAL_SITE_DATA.settings,
      stats: INITIAL_SITE_DATA.stats,
      categories: INITIAL_SITE_DATA.categories,
      posts: INITIAL_SITE_DATA.posts,
      featuredPosts: INITIAL_SITE_DATA.posts.filter((p) => p.featured_until && p.featured_until > nowIso),
      diary: INITIAL_SITE_DATA.diary
    };
  }

  const [settingsRes, statsRes, catsRes, postsRes, diaryRes] = await Promise.all([
    sb.from('site_settings').select('*').eq('id', 'main').maybeSingle(),
    sb.from('impact_stats').select('*').order('sort_order', { ascending: true }),
    sb.from('categories').select('*').eq('is_visible', true).order('sort_order', { ascending: true }),
    sb.from('posts').select('*').order('sort_order', { ascending: true }).order('event_date', { ascending: false }),
    sb.from('diary_entries').select('*').order('entry_date', { ascending: false })
  ]);

  const categories = catsRes.data?.length ? catsRes.data : INITIAL_SITE_DATA.categories;
  const visibleCatIds = new Set(categories.map((c) => c.id));
  const rawPosts = postsRes.data?.length ? postsRes.data : INITIAL_SITE_DATA.posts;
  const posts = rawPosts.filter((p) => visibleCatIds.has(p.category_id));
  const rawStats = statsRes.data?.length ? statsRes.data : INITIAL_SITE_DATA.stats;

  return {
    settings: settingsRes.data || INITIAL_SITE_DATA.settings,
    stats: syncAutoStats(rawStats, posts, categories),
    categories,
    posts,
    featuredPosts: posts.filter((p) => p.featured_until && p.featured_until > nowIso),
    diary: diaryRes.data?.length ? diaryRes.data : INITIAL_SITE_DATA.diary
  };
}

export default async function HomePage() {
  const sb = getSupabaseAdmin();
  const initialData = await loadInitialSiteData();
  return <TrustExperience initialData={initialData} isTrusteeMode={false} isDemoMode={!sb} />;
}
