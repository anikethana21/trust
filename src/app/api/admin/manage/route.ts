import { NextRequest, NextResponse } from 'next/server';
import { recordAuditLog, requireActiveTrustee } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { indexRagDocument } from '@/lib/aiAgent';
import { computeSyncedStatValue } from '@/lib/seedData';
import { removeStorageMediaByUrl, syncDatabaseImpactStats } from '@/lib/supabaseSync';

export async function GET() {
  const { trustee, errorResponse } = await requireActiveTrustee();
  if (errorResponse) return errorResponse;

  const sb = getSupabaseAdmin();
  if (!sb) {
    return NextResponse.json({ auditLogs: [], donations: [] });
  }

  const [logsRes, donationsRes] = await Promise.all([
    sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
    sb.from('donations').select('*').order('created_at', { ascending: false }).limit(50)
  ]);

  return NextResponse.json({
    auditLogs: logsRes.data || [],
    donations: donationsRes.data || []
  });
}

export async function POST(req: NextRequest) {
  const { trustee, errorResponse } = await requireActiveTrustee();
  if (errorResponse) return errorResponse;

  const sb = getSupabaseAdmin();
  if (!sb) {
    return NextResponse.json({ ok: true, mode: 'demo' });
  }

  const body = await req.json();

  if (body.action === 'replace_settings') {
    const { data: before } = await sb.from('site_settings').select('*').eq('id', 'main').maybeSingle();
    const payload = {
      id: 'main',
      hero_title_kn: body.hero_title_kn,
      hero_title_en: body.hero_title_en,
      hero_desc_kn: body.hero_desc_kn,
      hero_desc_en: body.hero_desc_en,
      trust_address: body.trust_address,
      trust_email: body.trust_email,
      trust_phone: body.trust_phone,
      upi_id: body.upi_id,
      is_placeholder: false,
      updated_at: new Date().toISOString()
    };

    const { data: after, error } = await sb
      .from('site_settings')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REPLACE_PLACEHOLDER',
      entityType: 'site_settings',
      entityId: 'main',
      summary: 'Updated Trust hero & contact settings',
      beforeData: before,
      afterData: after
    });
    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'replace_stat') {
    const { data: before } = await sb.from('impact_stats').select('*').eq('id', body.id).single();
    const isManualOverride = Boolean(body.is_manual_override);
    const { data: after, error } = await sb
      .from('impact_stats')
      .update({
        value_text: body.value_text,
        label_kn: body.label_kn,
        label_en: body.label_en,
        is_manual_override: isManualOverride,
        is_placeholder: false,
        updated_at: new Date().toISOString()
      })
      .eq('id', body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: isManualOverride ? 'MANUAL_STAT_OVERRIDE' : 'REPLACE_PLACEHOLDER',
      entityType: 'impact_stats',
      entityId: body.id,
      summary: isManualOverride
        ? `Manual override (not synced) for stat "${after?.label_en}" -> ${after?.value_text}`
        : `Updated stat "${after?.label_en}" -> ${after?.value_text}`,
      beforeData: before,
      afterData: after
    });
    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'resync_stat' || body.action === 'sync_all_stats') {
    const [statsRes, postsRes, catsRes] = await Promise.all([
      sb.from('impact_stats').select('*').order('sort_order', { ascending: true }),
      sb.from('posts').select('id, category_id, title_en, caption_en, impact_count'),
      sb.from('categories').select('id, slug, name_en')
    ]);
    const stats = statsRes.data || [];
    const posts = postsRes.data || [];
    const cats = catsRes.data || [];

    const targets =
      body.action === 'resync_stat'
        ? stats.filter((s) => s.id === body.id)
        : stats.filter((s) => !s.is_manual_override);

    await Promise.all(
      targets.map((s) => {
        const syncedVal = computeSyncedStatValue(s, posts, cats);
        return sb
          .from('impact_stats')
          .update({
            value_text: syncedVal,
            is_manual_override: false,
            updated_at: new Date().toISOString()
          })
          .eq('id', s.id);
      })
    );

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'SYNC_STATS',
      entityType: 'impact_stats',
      entityId: body.id || 'all',
      summary:
        body.action === 'resync_stat'
          ? `Re-enabled dynamic sync for stat ${body.id}`
          : `Synced ${targets.length} live stats (skipped manual overrides)`
    });

    return NextResponse.json({ ok: true, syncedCount: targets.length });
  }

  if (body.action === 'replace_category') {
    const { data: before } = await sb.from('categories').select('*').eq('id', body.id).single();
    const { data: after, error } = await sb
      .from('categories')
      .update({
        name_kn: body.name_kn,
        name_en: body.name_en,
        is_placeholder: false
      })
      .eq('id', body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REPLACE_PLACEHOLDER',
      entityType: 'categories',
      entityId: body.id,
      summary: `Updated category "${after?.name_en}"`,
      beforeData: before,
      afterData: after
    });
    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'replace_post') {
    const { data: before } = await sb.from('posts').select('*').eq('id', body.id).single();
    const updateFields: Record<string, unknown> = {
      title_kn: body.title_kn,
      title_en: body.title_en,
      caption_kn: body.caption_kn,
      caption_en: body.caption_en,
      location: body.location,
      media_url: body.media_url,
      media_type: body.media_type,
      impact_count:
        body.impact_count !== undefined && body.impact_count !== null && body.impact_count !== ''
          ? Number(body.impact_count)
          : null,
      is_placeholder: false
    };
    if (body.category_id) {
      updateFields.category_id = body.category_id;
    }

    const { data: after, error } = await sb
      .from('posts')
      .update(updateFields)
      .eq('id', body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REPLACE_PLACEHOLDER',
      entityType: 'posts',
      entityId: body.id,
      summary: `Updated post "${after?.title_en}"`,
      beforeData: before,
      afterData: after
    });

    if (after) {
      await indexRagDocument(
        'post',
        after.id,
        `${after.title_en} | ${after.title_kn}\n${after.caption_en}\n${after.caption_kn}\nLocation: ${after.location}`
      );
    }
    await syncDatabaseImpactStats(sb);

    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'create_category') {
    const nameEn = String(body.name_en || body.name_kn || '').trim();
    const nameKn = String(body.name_kn || body.name_en || '').trim();
    if (!nameEn) {
      return NextResponse.json({ error: 'Category name is required.' }, { status: 400 });
    }
    const baseSlug =
      nameEn
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'activity-category';
    const slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

    const { data: maxCat } = await sb
      .from('categories')
      .select('sort_order')
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: created, error } = await sb
      .from('categories')
      .insert({
        slug,
        name_en: nameEn,
        name_kn: nameKn,
        motif: 'feather',
        sort_order: (maxCat?.sort_order ?? 0) + 1,
        is_visible: true,
        is_placeholder: false
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'CREATE_CATEGORY',
      entityType: 'categories',
      entityId: created.id,
      summary: `Created activity category "${created.name_en}"`,
      afterData: created
    });
    return NextResponse.json({ ok: true, data: created });
  }

  if (body.action === 'toggle_category_visibility') {
    const { data: after, error } = await sb
      .from('categories')
      .update({ is_visible: Boolean(body.is_visible) })
      .eq('id', body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'TOGGLE_CATEGORY_VISIBILITY',
      entityType: 'categories',
      entityId: body.id,
      summary: `${after.is_visible ? 'Shown' : 'Hidden'} category "${after.name_en}"`
    });
    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'delete_category') {
    const [{ data: before }, { data: catPosts }] = await Promise.all([
      sb.from('categories').select('*').eq('id', body.id).maybeSingle(),
      sb.from('posts').select('id, media_url').eq('category_id', body.id)
    ]);
    const { error } = await sb.from('categories').delete().eq('id', body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (catPosts?.length) {
      await Promise.all(
        catPosts.flatMap((p) => [
          sb.from('rag_documents').delete().match({ source_type: 'post', source_id: p.id }),
          removeStorageMediaByUrl(sb, p.media_url)
        ])
      );
    }
    await syncDatabaseImpactStats(sb);

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'DELETE_CATEGORY',
      entityType: 'categories',
      entityId: body.id,
      summary: `Removed category "${before?.name_en || body.id}"`,
      beforeData: before
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'create_post') {
    const now = new Date();
    const days = Number(body.feature_days ?? 0);
    const featuredUntil = days > 0 ? new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString() : null;

    const { data: maxPost } = await sb
      .from('posts')
      .select('sort_order')
      .eq('category_id', body.category_id)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: created, error } = await sb
      .from('posts')
      .insert({
        category_id: body.category_id,
        media_url: body.media_url,
        media_type: body.media_type || 'image',
        title_kn: body.title_kn || body.title_en,
        title_en: body.title_en || body.title_kn,
        caption_kn: body.caption_kn || body.caption_en || '',
        caption_en: body.caption_en || body.caption_kn || '',
        location: body.location || 'Bengaluru',
        author_kn: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ತಂಡ',
        author_en: 'Shree Paanchajanya Team',
        event_date: now.toISOString(),
        featured_until: featuredUntil,
        impact_count:
          body.impact_count !== undefined && body.impact_count !== null && body.impact_count !== ''
            ? Number(body.impact_count)
            : null,
        sort_order: (maxPost?.sort_order ?? 0) + 1,
        is_placeholder: false,
        created_by: trustee.email
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'PUBLISH_POST',
      entityType: 'posts',
      entityId: created.id,
      summary: `Added activity post "${created.title_en}"`,
      afterData: created
    });

    await indexRagDocument(
      'post',
      created.id,
      `${created.title_en} | ${created.title_kn}\n${created.caption_en}\n${created.caption_kn}\nLocation: ${created.location}`
    );
    await syncDatabaseImpactStats(sb);

    return NextResponse.json({ ok: true, data: created });
  }

  if (body.action === 'reorder_post') {
    const { data: catPosts } = await sb
      .from('posts')
      .select('*')
      .eq('category_id', body.category_id)
      .order('sort_order', { ascending: true })
      .order('event_date', { ascending: false });
    if (!catPosts) return NextResponse.json({ ok: false });
    const idx = catPosts.findIndex((p) => p.id === body.id);
    const swapIdx = body.direction === 'prev' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= catPosts.length) return NextResponse.json({ ok: true });

    const reordered = [...catPosts];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    await Promise.all(
      reordered.map((p, orderIdx) => sb.from('posts').update({ sort_order: orderIdx + 1 }).eq('id', p.id))
    );

    const moved = catPosts[idx];
    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REORDER_POST',
      entityType: 'posts',
      entityId: moved.id,
      summary: `Moved activity "${moved.title_en}" ${body.direction}`
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'toggle_post_spotlight') {
    const featuredUntil = body.featured
      ? new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const { data: after, error } = await sb
      .from('posts')
      .update({ featured_until: featuredUntil })
      .eq('id', body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'TOGGLE_SPOTLIGHT',
      entityType: 'posts',
      entityId: body.id,
      summary: `${body.featured ? 'Pinned' : 'Unpinned'} "${after.title_en}" in top banner`
    });
    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'delete_post') {
    const { data: before } = await sb.from('posts').select('*').eq('id', body.id).maybeSingle();
    const { error } = await sb.from('posts').delete().eq('id', body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await Promise.all([
      sb.from('rag_documents').delete().match({ source_type: 'post', source_id: body.id }),
      removeStorageMediaByUrl(sb, before?.media_url),
      syncDatabaseImpactStats(sb)
    ]);

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'DELETE_POST',
      entityType: 'posts',
      entityId: body.id,
      summary: `Deleted activity post "${before?.title_en || body.id}"`,
      beforeData: before
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'delete_diary') {
    const { data: before } = await sb.from('diary_entries').select('*').eq('id', body.id).maybeSingle();
    const { error } = await sb.from('diary_entries').delete().eq('id', body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await sb.from('rag_documents').delete().match({ source_type: 'diary', source_id: body.id });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'DELETE_DIARY',
      entityType: 'diary_entries',
      entityId: body.id,
      summary: `Deleted diary entry "${before?.title_en || body.id}"`,
      beforeData: before
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'replace_diary') {
    const { data: before } = await sb.from('diary_entries').select('*').eq('id', body.id).single();
    const { data: after, error } = await sb
      .from('diary_entries')
      .update({
        title_kn: body.title_kn,
        title_en: body.title_en,
        excerpt_kn: body.excerpt_kn,
        excerpt_en: body.excerpt_en,
        body_kn: body.body_kn,
        body_en: body.body_en,
        entry_date: body.entry_date,
        is_placeholder: false
      })
      .eq('id', body.id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REPLACE_PLACEHOLDER',
      entityType: 'diary_entries',
      entityId: body.id,
      summary: `Updated diary entry "${after?.title_en}"`,
      beforeData: before,
      afterData: after
    });

    if (after) {
      await indexRagDocument(
        'diary',
        after.id,
        `${after.title_en} | ${after.title_kn}\n${after.body_en}\n${after.body_kn}`
      );
    }

    return NextResponse.json({ ok: true, data: after });
  }

  if (body.action === 'reorder_category') {
    const { data: cats } = await sb.from('categories').select('*').order('sort_order', { ascending: true });
    if (!cats) return NextResponse.json({ ok: false });
    const idx = cats.findIndex((c) => c.id === body.id);
    const swapIdx = body.direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= cats.length) return NextResponse.json({ ok: true });

    const reordered = [...cats];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    await Promise.all(
      reordered.map((c, orderIdx) =>
        sb.from('categories').update({ sort_order: orderIdx + 1 }).eq('id', c.id)
      )
    );

    const moved = cats[idx];
    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'REORDER_CATEGORY',
      entityType: 'categories',
      entityId: moved.id,
      summary: `Moved category "${moved.name_en}" ${body.direction}`
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === 'create_diary') {
    const { data: created, error } = await sb
      .from('diary_entries')
      .insert({
        title_kn: body.title_kn || body.title_en,
        title_en: body.title_en || body.title_kn,
        excerpt_kn: body.excerpt_kn || body.excerpt_en || '',
        excerpt_en: body.excerpt_en || body.excerpt_kn || '',
        body_kn: body.body_kn || body.body_en || '',
        body_en: body.body_en || body.body_kn || '',
        entry_date: body.entry_date || new Date().toISOString().slice(0, 10),
        read_minutes: 3,
        is_placeholder: false,
        created_by: trustee.email
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'CREATE_DIARY',
      entityType: 'diary_entries',
      entityId: created.id,
      summary: `Published diary entry "${created.title_en}"`,
      afterData: created
    });

    await indexRagDocument(
      'diary',
      created.id,
      `${created.title_en} | ${created.title_kn}\n${created.body_en}\n${created.body_kn}`
    );

    return NextResponse.json({ ok: true, data: created });
  }

  if (body.action === 'verify_donation') {
    const receiptNo = `SPCT-80G-${Date.now().toString().slice(-6)}`;
    const { data: after } = await sb
      .from('donations')
      .update({
        status: 'verified',
        verified_by: trustee.email,
        receipt_no: receiptNo
      })
      .eq('id', body.id)
      .select()
      .single();

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'VERIFY_DONATION',
      entityType: 'donations',
      entityId: body.id,
      summary: `Verified donation Rs.${after?.amount_inr} from ${after?.donor_name} (${receiptNo})`,
      afterData: after
    });
    return NextResponse.json({ ok: true, data: after });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
