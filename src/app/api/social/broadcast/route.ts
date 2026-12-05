import { NextRequest, NextResponse } from 'next/server';
import { recordAuditLog, requireActiveTrustee } from '@/lib/auth';
import { dispatchSocialBroadcast, type SocialPlatform } from '@/lib/socialBroadcast';

const VALID_PLATFORMS: SocialPlatform[] = ['fb', 'ig', 'yt', 'x', 'wa'];

export async function POST(req: NextRequest) {
  const { trustee, errorResponse } = await requireActiveTrustee();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const rawPlatforms: string[] = Array.isArray(body.platforms) ? body.platforms : VALID_PLATFORMS;
    const platforms = rawPlatforms.filter((p): p is SocialPlatform =>
      VALID_PLATFORMS.includes(p as SocialPlatform)
    );

    if (!body.title_en && !body.title_kn) {
      return NextResponse.json({ error: 'Post title is required for broadcast.' }, { status: 400 });
    }

    const origin = req.nextUrl.origin;
    const result = await dispatchSocialBroadcast({
      title_en: String(body.title_en || body.title_kn || ''),
      title_kn: String(body.title_kn || body.title_en || ''),
      caption_en: String(body.caption_en || body.caption_kn || ''),
      caption_kn: String(body.caption_kn || body.caption_en || ''),
      location: body.location ? String(body.location) : undefined,
      media_url: body.media_url ? String(body.media_url) : undefined,
      media_type: body.media_type === 'video' ? 'video' : 'image',
      platforms,
      site_url: String(body.site_url || origin)
    });

    await recordAuditLog({
      actorEmail: trustee.email,
      action: 'SOCIAL_BROADCAST',
      entityType: 'social_dispatch',
      summary: `Dispatched "${body.title_en || body.title_kn}" to [${platforms.join(', ')}]`,
      afterData: result.results
    });

    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json({ error: 'Could not dispatch social broadcast.' }, { status: 500 });
  }
}

