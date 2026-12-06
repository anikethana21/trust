import { redirect } from 'next/navigation';
import TrustExperience from '@/components/TrustExperience';
import { getAuthenticatedTrustee } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { INITIAL_SITE_DATA, syncAutoStats } from '@/lib/seedData';

export const dynamic = 'force-dynamic';

export default async function TrusteePage() {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    redirect('/');
  }

  const sb = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  if (!sb) {
    const initialData = {
      settings: INITIAL_SITE_DATA.settings,
      stats: INITIAL_SITE_DATA.stats,
      categories: INITIAL_SITE_DATA.categories,
      posts: INITIAL_SITE_DATA.posts,
      featuredPosts: INITIAL_SITE_DATA.posts.filter((p) => p.featured_until && p.featured_until > nowIso),
      diary: INITIAL_SITE_DATA.diary
    };
    return (
      <TrustExperience
        initialData={initialData}
        isTrusteeMode={true}
        trusteeEmail={trustee.email}
        isDemoMode={true}
        mustChangePassword={trustee.mustChangePassword}
      />
    );
  }

  const [settingsRes, statsRes, catsRes, postsRes, diaryRes] = await Promise.all([
    sb.from('site_settings').select('*').eq('id', 'main').maybeSingle(),
    sb.from('impact_stats').select('*').order('sort_order', { ascending: true }),
    sb.from('categories').select('*').order('sort_order', { ascending: true }),
    sb.from('posts').select('*').order('sort_order', { ascending: true }).order('event_date', { ascending: false }),
    sb.from('diary_entries').select('*').order('entry_date', { ascending: false })
  ]);

  const isInitializedDb = Boolean(settingsRes.data);
  const posts = isInitializedDb
    ? postsRes.data || []
    : postsRes.data?.length
    ? postsRes.data
    : INITIAL_SITE_DATA.posts;
  const categories = isInitializedDb
    ? catsRes.data || []
    : catsRes.data?.length
    ? catsRes.data
    : INITIAL_SITE_DATA.categories;
  const rawStats = isInitializedDb
    ? statsRes.data || []
    : statsRes.data?.length
    ? statsRes.data
    : INITIAL_SITE_DATA.stats;

  const initialData = {
    settings: settingsRes.data || INITIAL_SITE_DATA.settings,
    stats: syncAutoStats(rawStats, posts, categories),
    categories,
    posts,
    featuredPosts: posts.filter((p) => p.featured_until && p.featured_until > nowIso),
    diary: isInitializedDb
      ? diaryRes.data || []
      : diaryRes.data?.length
      ? diaryRes.data
      : INITIAL_SITE_DATA.diary
  };

  return (
    <TrustExperience
      initialData={initialData}
      isTrusteeMode={true}
      trusteeEmail={trustee.email}
      isDemoMode={false}
      mustChangePassword={trustee.mustChangePassword}
    />
  );
}
