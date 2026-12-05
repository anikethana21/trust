import crypto from 'crypto';

export type SocialPlatform = 'fb' | 'ig' | 'yt' | 'x' | 'wa';

export interface BroadcastPayload {
  title_en: string;
  title_kn: string;
  caption_en: string;
  caption_kn: string;
  location?: string;
  media_url?: string;
  media_type?: 'image' | 'video';
  platforms: SocialPlatform[];
  site_url?: string;
}

export interface PlatformDispatchResult {
  platform: SocialPlatform;
  status: 'sent' | 'webhook_sent' | 'manual_share_only' | 'skipped' | 'error';
  detail: string;
}

export interface ShareLinks {
  wa: string;
  x: string;
  fb: string;
  igCaption: string;
  ytStudioUrl: string;
}

export function buildBilingualCaption(payload: BroadcastPayload): string {
  const loc = payload.location ? ` (${payload.location})` : '';
  const parts = [
    `Shree Paanchajanya Charitable Trust (R)${loc}`,
    `${payload.title_kn} | ${payload.title_en}`,
    payload.caption_kn,
    payload.caption_en,
    payload.site_url ? `More: ${payload.site_url}` : '',
    '#ShreePaanchajanya #Annadana #Seva #Karnataka'
  ].filter(Boolean);
  return parts.join('\n\n');
}

export function buildShareLinks(payload: BroadcastPayload): ShareLinks {
  const fullCaption = buildBilingualCaption(payload);
  const shortX = `${payload.title_en}${payload.location ? ` (${payload.location})` : ''} — ${payload.caption_en}`.slice(
    0,
    240
  );
  const siteUrl = payload.site_url || 'https://shreepaanchajanya.org.in';
  return {
    wa: `https://wa.me/?text=${encodeURIComponent(fullCaption)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shortX)}&url=${encodeURIComponent(siteUrl)}`,
    fb: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(siteUrl)}&quote=${encodeURIComponent(
      `${payload.title_en} — ${payload.caption_en}`
    )}`,
    igCaption: fullCaption,
    ytStudioUrl: 'https://studio.youtube.com'
  };
}

function percentEncode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function buildOAuth1Header(method: string, url: string): string {
  const apiKey = process.env.X_API_KEY!;
  const apiSecret = process.env.X_API_SECRET!;
  const token = process.env.X_ACCESS_TOKEN!;
  const tokenSecret = process.env.X_ACCESS_TOKEN_SECRET!;

  const oauthParams: Record<string, string> = {
    oauth_consumer_key: apiKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: token,
    oauth_version: '1.0'
  };

  const paramStr = Object.keys(oauthParams)
    .sort()
    .map((k) => `${percentEncode(k)}=${percentEncode(oauthParams[k])}`)
    .join('&');

  const baseStr = `${method.toUpperCase()}&${percentEncode(url)}&${percentEncode(paramStr)}`;
  const signingKey = `${percentEncode(apiSecret)}&${percentEncode(tokenSecret)}`;
  const signature = crypto.createHmac('sha1', signingKey).update(baseStr).digest('base64');

  const headerParams: Record<string, string> = { ...oauthParams, oauth_signature: signature };
  return (
    'OAuth ' +
    Object.keys(headerParams)
      .sort()
      .map((k) => `${percentEncode(k)}="${percentEncode(headerParams[k])}"`)
      .join(', ')
  );
}

export async function dispatchSocialBroadcast(payload: BroadcastPayload): Promise<{
  results: PlatformDispatchResult[];
  shareLinks: ShareLinks;
}> {
  const shareLinks = buildShareLinks(payload);
  const fullCaption = buildBilingualCaption(payload);
  const isHttpsMedia = Boolean(payload.media_url && payload.media_url.startsWith('https://'));
  const results: PlatformDispatchResult[] = [];

  // 1. Unified Automation Webhook (Make.com / n8n / Zapier)
  const webhookUrl = process.env.SOCIAL_DISPATCH_WEBHOOK_URL;
  let webhookSent = false;
  if (webhookUrl) {
    try {
      const whRes = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          formatted_caption: fullCaption,
          share_links: shareLinks,
          dispatched_at: new Date().toISOString()
        })
      });
      webhookSent = whRes.ok;
    } catch {
      webhookSent = false;
    }
  }

  for (const platform of payload.platforms) {
    if (platform === 'fb') {
      const pageId = process.env.META_FB_PAGE_ID;
      const token = process.env.META_PAGE_ACCESS_TOKEN;
      if (pageId && token && isHttpsMedia) {
        try {
          const endpoint =
            payload.media_type === 'video'
              ? `https://graph.facebook.com/v21.0/${pageId}/videos`
              : `https://graph.facebook.com/v21.0/${pageId}/photos`;
          const fbRes = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...(payload.media_type === 'video'
                ? { file_url: payload.media_url, description: fullCaption }
                : { url: payload.media_url, caption: fullCaption }),
              access_token: token
            })
          });
          results.push({
            platform: 'fb',
            status: fbRes.ok ? 'sent' : 'error',
            detail: fbRes.ok ? 'Posted to Facebook Page' : `Facebook API HTTP ${fbRes.status}`
          });
          continue;
        } catch {
          results.push({ platform: 'fb', status: 'error', detail: 'Facebook request failed' });
          continue;
        }
      }
      results.push({
        platform: 'fb',
        status: webhookSent ? 'webhook_sent' : 'manual_share_only',
        detail: webhookSent
          ? 'Sent via Social Automation Webhook'
          : isHttpsMedia
          ? 'Configure META_FB_PAGE_ID + META_PAGE_ACCESS_TOKEN or use 1-click Share'
          : 'Requires public HTTPS media URL (Cloudinary) or use 1-click Share'
      });
    } else if (platform === 'ig') {
      const igUserId = process.env.META_IG_USER_ID;
      const token = process.env.META_PAGE_ACCESS_TOKEN;
      if (igUserId && token && isHttpsMedia) {
        try {
          const containerRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...(payload.media_type === 'video'
                ? { media_type: 'REELS', video_url: payload.media_url }
                : { image_url: payload.media_url }),
              caption: fullCaption,
              access_token: token
            })
          });
          const containerJson = await containerRes.json();
          if (containerRes.ok && containerJson.id) {
            const pubRes = await fetch(`https://graph.facebook.com/v21.0/${igUserId}/media_publish`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ creation_id: containerJson.id, access_token: token })
            });
            results.push({
              platform: 'ig',
              status: pubRes.ok ? 'sent' : 'error',
              detail: pubRes.ok ? 'Published to Instagram' : `Instagram publish HTTP ${pubRes.status}`
            });
            continue;
          }
          results.push({ platform: 'ig', status: 'error', detail: 'Instagram media container error' });
          continue;
        } catch {
          results.push({ platform: 'ig', status: 'error', detail: 'Instagram request failed' });
          continue;
        }
      }
      results.push({
        platform: 'ig',
        status: webhookSent ? 'webhook_sent' : 'manual_share_only',
        detail: webhookSent
          ? 'Sent via Social Automation Webhook'
          : 'Add META_IG_USER_ID + Cloudinary HTTPS URL, or copy caption below'
      });
    } else if (platform === 'x') {
      if (
        process.env.X_API_KEY &&
        process.env.X_API_SECRET &&
        process.env.X_ACCESS_TOKEN &&
        process.env.X_ACCESS_TOKEN_SECRET
      ) {
        try {
          const tweetUrl = 'https://api.twitter.com/2/tweets';
          const text = `${payload.title_en}${payload.location ? ` (${payload.location})` : ''}\n${payload.caption_en}\n${payload.site_url || ''}`.slice(
            0,
            275
          );
          const xRes = await fetch(tweetUrl, {
            method: 'POST',
            headers: {
              Authorization: buildOAuth1Header('POST', tweetUrl),
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ text })
          });
          results.push({
            platform: 'x',
            status: xRes.ok ? 'sent' : 'error',
            detail: xRes.ok ? 'Posted to X (Twitter)' : `X API HTTP ${xRes.status}`
          });
          continue;
        } catch {
          results.push({ platform: 'x', status: 'error', detail: 'X API request failed' });
          continue;
        }
      }
      results.push({
        platform: 'x',
        status: webhookSent ? 'webhook_sent' : 'manual_share_only',
        detail: webhookSent ? 'Sent via Social Automation Webhook' : 'Use 1-click X share button'
      });
    } else if (platform === 'wa') {
      const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
      const recipients = (process.env.WHATSAPP_BROADCAST_RECIPIENTS || '')
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);
      if (phoneId && waToken && recipients.length > 0) {
        try {
          let sentCount = 0;
          await Promise.all(
            recipients.slice(0, 20).map(async (to) => {
              const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${waToken}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  to,
                  type: 'text',
                  text: { body: fullCaption }
                })
              });
              if (r.ok) sentCount++;
            })
          );
          results.push({
            platform: 'wa',
            status: sentCount > 0 ? 'sent' : 'error',
            detail: `Sent to ${sentCount}/${recipients.length} WhatsApp Cloud recipients`
          });
          continue;
        } catch {
          results.push({ platform: 'wa', status: 'error', detail: 'WhatsApp Cloud request failed' });
          continue;
        }
      }
      results.push({
        platform: 'wa',
        status: webhookSent ? 'webhook_sent' : 'manual_share_only',
        detail: webhookSent ? 'Sent via Social Automation Webhook' : 'Use 1-click WhatsApp Share button'
      });
    } else if (platform === 'yt') {
      const ytHook = process.env.YOUTUBE_WEBHOOK_URL;
      if (ytHook && payload.media_type === 'video') {
        try {
          const yRes = await fetch(ytHook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: payload.title_en,
              description: fullCaption,
              video_url: payload.media_url
            })
          });
          results.push({
            platform: 'yt',
            status: yRes.ok ? 'sent' : 'error',
            detail: yRes.ok ? 'Dispatched to YouTube pipeline' : `YouTube webhook HTTP ${yRes.status}`
          });
          continue;
        } catch {
          results.push({ platform: 'yt', status: 'error', detail: 'YouTube dispatch failed' });
          continue;
        }
      }
      results.push({
        platform: 'yt',
        status: webhookSent ? 'webhook_sent' : payload.media_type === 'video' ? 'manual_share_only' : 'skipped',
        detail:
          payload.media_type === 'video'
            ? webhookSent
              ? 'Sent via Social Automation Webhook'
              : 'Open YouTube Studio link with copied description'
            : 'YouTube supports video posts only'
      });
    }
  }

  return { results, shareLinks };
}
