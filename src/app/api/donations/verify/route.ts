import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { recordAuditLog } from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = checkRateLimit(`verify:${ip}`, 15, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Too many verification attempts.' }, { status: 429 });
    }

    const body = await req.json();
    const orderId = String(body.razorpay_order_id || '').trim().slice(0, 80);
    const paymentId = String(body.razorpay_payment_id || '').trim().slice(0, 80);
    const signature = String(body.razorpay_signature || '').trim().slice(0, 128);
    const donorName = String(body.donor_name || '').trim().slice(0, 120);
    const donorContact = String(body.donor_contact || '').trim().slice(0, 120);
    const donorPan = String(body.donor_pan || '').trim().toUpperCase().slice(0, 10);
    const amountInr = Number(body.amount_inr || 0);

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return NextResponse.json({ error: 'Payment gateway secret is not configured.' }, { status: 400 });
    }
    if (!orderId || !paymentId || !signature || !donorName || amountInr < 1) {
      return NextResponse.json({ error: 'Missing required payment verification parameters.' }, { status: 400 });
    }

    const expectedSig = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
    const valid =
      signature.length === expectedSig.length &&
      crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig));

    if (!valid) {
      return NextResponse.json({ error: 'Invalid payment signature.' }, { status: 400 });
    }

    const receiptNo = `SPCT-80G-${Date.now().toString().slice(-6)}`;
    const sb = getSupabaseAdmin();
    if (!sb) {
      return NextResponse.json({
        ok: true,
        mode: 'demo',
        donation: {
          id: `don-${Date.now()}`,
          donor_name: donorName,
          donor_contact: donorContact,
          donor_pan: donorPan || undefined,
          amount_inr: amountInr,
          utr_reference: paymentId,
          payment_gateway: 'razorpay',
          payment_order_id: orderId,
          status: 'verified',
          verified_by: 'Razorpay Gateway (Auto)',
          receipt_no: receiptNo,
          created_at: new Date().toISOString()
        }
      });
    }

    const { data, error } = await sb
      .from('donations')
      .insert({
        donor_name: donorName,
        donor_contact: donorContact,
        donor_pan: donorPan || null,
        amount_inr: amountInr,
        utr_reference: paymentId,
        payment_gateway: 'razorpay',
        payment_order_id: orderId,
        status: 'verified',
        verified_by: 'Razorpay Gateway (Auto)',
        receipt_no: receiptNo
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await recordAuditLog({
      actorEmail: 'razorpay-gateway@system',
      action: 'ONLINE_DONATION_VERIFIED',
      entityType: 'donations',
      entityId: data.id,
      summary: `Verified Razorpay donation Rs.${amountInr} from ${donorName} (${receiptNo})`,
      afterData: data
    });

    return NextResponse.json({ ok: true, mode: 'supabase', donation: data });
  } catch {
    return NextResponse.json({ error: 'Could not verify payment.' }, { status: 500 });
  }
}

