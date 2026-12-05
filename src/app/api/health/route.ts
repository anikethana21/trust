import { NextResponse } from 'next/server';
import { getAllowedTrusteeIdentifiers } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const cloudinaryConfigured = Boolean(
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );

  const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

  return NextResponse.json({
    ok: true,
    services: {
      geminiAi: Boolean(process.env.GEMINI_API_KEY),
      databaseSupabase: isSupabaseConfigured(),
      mediaCloudinary: cloudinaryConfigured,
      mediaSupabaseStorage: isSupabaseConfigured(),
      mediaLocalFallback: true,
      paymentRazorpay: razorpayConfigured,
      paymentUpiQr: true,
      trusteeAllowlistCount: getAllowedTrusteeIdentifiers().length,
      social: {
        webhook: Boolean(process.env.SOCIAL_DISPATCH_WEBHOOK_URL),
        facebook: Boolean(process.env.META_FB_PAGE_ID && process.env.META_PAGE_ACCESS_TOKEN),
        instagram: Boolean(process.env.META_IG_USER_ID && process.env.META_PAGE_ACCESS_TOKEN),
        x: Boolean(
          process.env.X_API_KEY &&
          process.env.X_API_SECRET &&
          process.env.X_ACCESS_TOKEN &&
          process.env.X_ACCESS_TOKEN_SECRET
        ),
        whatsapp: Boolean(
          process.env.WHATSAPP_PHONE_NUMBER_ID &&
          process.env.WHATSAPP_ACCESS_TOKEN &&
          process.env.WHATSAPP_BROADCAST_RECIPIENTS
        ),
        youtube: Boolean(process.env.YOUTUBE_WEBHOOK_URL)
      }
    }
  });
}

