import type { SupabaseClient } from '@supabase/supabase-js';
import { computeSyncedStatValue } from './seedData';

const STORAGE_BUCKET = 'trust-media';
const PUBLIC_PREFIX = `/storage/v1/object/public/${STORAGE_BUCKET}/`;

export async function syncDatabaseImpactStats(sb: SupabaseClient) {
  const [statsRes, postsRes, catsRes] = await Promise.all([
    sb.from('impact_stats').select('*').order('sort_order', { ascending: true }),
    sb.from('posts').select('id, category_id, title_en, caption_en, impact_count'),
    sb.from('categories').select('id, slug, name_en')
  ]);

  const stats = statsRes.data || [];
  const posts = postsRes.data || [];
  const cats = catsRes.data || [];

  const eligible = stats.filter((s) => !s.is_manual_override);
  if (eligible.length > 0) {
    await Promise.all(
      eligible.map((s) => {
        const syncedVal = computeSyncedStatValue(s, posts, cats);
        return sb
          .from('impact_stats')
          .update({
            value_text: syncedVal,
            updated_at: new Date().toISOString()
          })
          .eq('id', s.id);
      })
    );
  }
  return eligible.length;
}

export async function removeStorageMediaByUrl(sb: SupabaseClient, mediaUrl?: string | null) {
  if (!mediaUrl) return;
  const idx = mediaUrl.indexOf(PUBLIC_PREFIX);
  if (idx === -1) return;
  const objectPath = decodeURIComponent(mediaUrl.slice(idx + PUBLIC_PREFIX.length).split('?')[0]);
  if (!objectPath) return;
  await sb.storage.from(STORAGE_BUCKET).remove([objectPath]);
}
