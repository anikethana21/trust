import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedTrustee } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { INITIAL_SITE_DATA } from '@/lib/seedData';
import { analyzeTrusteeSubmission } from '@/lib/aiAgent';

export async function POST(req: NextRequest) {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { rawNotes, mediaUrl, mediaType } = await req.json();
  if (!rawNotes || typeof rawNotes !== 'string') {
    return NextResponse.json({ error: 'Please enter a brief description.' }, { status: 400 });
  }

  const sb = getSupabaseAdmin();
  let existingCategories = INITIAL_SITE_DATA.categories.map((c) => ({
    id: c.id,
    slug: c.slug,
    name_kn: c.name_kn,
    name_en: c.name_en
  }));

  if (sb) {
    const { data } = await sb.from('categories').select('id, slug, name_kn, name_en').order('sort_order');
    if (data?.length) existingCategories = data;
  }

  const recommendation = await analyzeTrusteeSubmission({
    rawNotes,
    mediaUrl,
    mediaType,
    existingCategories
  });

  return NextResponse.json({ ok: true, recommendation });
}
