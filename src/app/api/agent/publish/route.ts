import { NextRequest, NextResponse } from 'next/server';
import { recordAuditLog, requireActiveTrustee } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { indexRagDocument } from '@/lib/aiAgent';
import { syncDatabaseImpactStats } from '@/lib/supabaseSync';

export async function POST(req: NextRequest) {
  const { trustee, errorResponse } = await requireActiveTrustee();
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const sb = getSupabaseAdmin();

  if (!sb) {
    return NextResponse.json({
      ok: true,
      mode: 'demo',
      message: 'Published in local preview mode. Connect Supabase to persist permanently.'
    });
  }

  let categoryId = body.recommended_category_id as string | null;

  // Auto-create new category if AI Agent recommended one
  if (!categoryId && body.create_new_category) {
    const { data: maxCat } = await sb
      .from('categories')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = (maxCat?.sort_order ?? 0) + 1;
    const { data: newCat, error: catErr } = await sb
      .from('categories')
      .insert({
        slug: body.create_new_category.slug,
        name_kn: body.create_new_category.name_kn,
        name_en: body.create_new_category.name_en,
        sort_order: nextOrder,
        is_visible: true,
        is_placeholder: false
      })
      .select()
      .single();

    if (catErr) {
      return NextResponse.json({ error: catErr.message }, { status: 500 });
    }

    categoryId = newCat.id;
    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'CREATE_CATEGORY',
      entityType: 'categories',
      entityId: newCat.id,
      summary: `AI Agent auto-created category "${newCat.name_en}"`,
      afterData: newCat
    });
  }

  const now = new Date();
  const days = Number(body.feature_in_marquee_days ?? 10);
  const featuredUntil = days > 0 ? new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString() : null;

  const { data: newPost, error: postErr } = await sb
    .from('posts')
    .insert({
      category_id: categoryId,
      media_url: body.media_url,
      media_type: body.media_type || 'image',
      title_kn: body.title_kn,
      title_en: body.title_en,
      caption_kn: body.caption_kn,
      caption_en: body.caption_en,
      location: body.location || 'Bengaluru',
      author_kn: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ತಂಡ',
      author_en: 'Shree Paanchajanya Team',
      event_date: now.toISOString(),
      featured_until: featuredUntil,
      impact_count:
        body.impact_count !== undefined && body.impact_count !== null && body.impact_count !== ''
          ? Number(body.impact_count)
          : null,
      is_placeholder: false,
      created_by: trustee.email
    })
    .select()
    .single();

  if (postErr) {
    return NextResponse.json({ error: postErr.message }, { status: 500 });
  }

  await recordAuditLog({
    actorEmail: trustee.email,
    action: 'PUBLISH_POST',
    entityType: 'posts',
    entityId: newPost.id,
    summary: `Published ${newPost.media_type} post "${newPost.title_en}"`,
    afterData: newPost
  });

  // Auto-index into RAG vector store & re-sync live stats
  await Promise.all([
    indexRagDocument(
      'post',
      newPost.id,
      `${newPost.title_en} | ${newPost.title_kn}\n${newPost.caption_en}\n${newPost.caption_kn}\nLocation: ${newPost.location}`
    ),
    syncDatabaseImpactStats(sb)
  ]);

  // Optionally publish Diary entry
  if (body.should_create_diary) {
    const { data: diaryRow } = await sb
      .from('diary_entries')
      .insert({
        title_kn: body.title_kn,
        title_en: body.title_en,
        excerpt_kn: body.diary_excerpt_kn || body.caption_kn,
        excerpt_en: body.diary_excerpt_en || body.caption_en,
        body_kn: body.diary_excerpt_kn || body.caption_kn,
        body_en: body.diary_excerpt_en || body.caption_en,
        is_placeholder: false,
        created_by: trustee.email
      })
      .select()
      .single();

    if (diaryRow) {
      await indexRagDocument(
        'diary',
        diaryRow.id,
        `${diaryRow.title_en} | ${diaryRow.title_kn}\n${diaryRow.body_en}\n${diaryRow.body_kn}`
      );
    }
  }

  return NextResponse.json({ ok: true, post: newPost });
}
