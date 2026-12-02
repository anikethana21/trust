import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getAuthenticatedTrustee } from '@/lib/auth';

export async function POST() {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    return NextResponse.json({ configured: false });
  }

  const timestamp = Math.round(Date.now() / 1000);
  const folder = 'panchajanya-trust';
  const toSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(toSign).digest('hex');

  return NextResponse.json({
    configured: true,
    cloudName,
    apiKey,
    timestamp,
    folder,
    signature
  });
}
