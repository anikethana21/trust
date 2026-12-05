import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { requireActiveTrustee } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/supabase';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // Images are compressed <1MB client-side
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const BUCKET = 'trust-media';

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov'
};

const ALLOWED_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm', 'mov']);

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireActiveTrustee();
  if (errorResponse) return errorResponse;

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'File is required.' }, { status: 400 });
    }

    const mime = (file.type || '').toLowerCase();
    const ext = EXT_BY_MIME[mime];
    if (!ext || !ALLOWED_EXTS.has(ext)) {
      return NextResponse.json(
        { error: 'Unsupported file format. Allowed: JPG, PNG, WebP, GIF, MP4, WebM, MOV.' },
        { status: 400 }
      );
    }

    const isVideo = mime.startsWith('video/');
    const maxAllowed = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size <= 0 || file.size > maxAllowed) {
      return NextResponse.json(
        { error: isVideo ? 'Video must be under 25 MB.' : 'Image must be compressed under 2 MB.' },
        { status: 400 }
      );
    }

    const safeBase =
      file.name
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || 'media';

    const filename = `${Date.now()}-${safeBase}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    // 1. Prefer Supabase Storage bucket ("trust-media") when Supabase is configured
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error: bucketCheckErr } = await sb.storage.getBucket(BUCKET);
      if (bucketCheckErr) {
        await sb.storage.createBucket(BUCKET, {
          public: true,
          fileSizeLimit: MAX_VIDEO_BYTES,
          allowedMimeTypes: Object.keys(EXT_BY_MIME)
        });
      }

      const objectPath = `activities/${filename}`;
      const { error: upErr } = await sb.storage.from(BUCKET).upload(objectPath, buffer, {
        contentType: mime,
        cacheControl: '31536000',
        upsert: false
      });

      if (upErr) {
        return NextResponse.json({ error: `Supabase upload failed: ${upErr.message}` }, { status: 500 });
      }

      const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(objectPath);
      return NextResponse.json({
        ok: true,
        url: pub.publicUrl,
        type: isVideo ? 'video' : 'image',
        storage: 'supabase',
        sizeBytes: buffer.length
      });
    }

    // 2. Local disk fallback (/public/uploads) for local dev preview
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadsDir, { recursive: true });
    await writeFile(path.join(uploadsDir, filename), buffer);

    return NextResponse.json({
      ok: true,
      url: `/uploads/${filename}`,
      type: isVideo ? 'video' : 'image',
      storage: 'local',
      sizeBytes: buffer.length
    });
  } catch {
    return NextResponse.json({ error: 'Upload failed.' }, { status: 500 });
  }
}
