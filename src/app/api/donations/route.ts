import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = checkRateLimit(`donate:${ip}`, 15, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Please wait ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const donorName = String(body.donor_name || '').trim().slice(0, 120);
    const donorContact = String(body.donor_contact || '').trim().slice(0, 120);
    const donorPan = String(body.donor_pan || '').trim().toUpperCase().slice(0, 10);
    const amount = Number(body.amount_inr || 0);
    const utr = String(body.utr_reference || '').trim().slice(0, 64);
    const paymentGateway = String(body.payment_gateway || 'upi_manual').trim().slice(0, 32);

    if (!donorName || !Number.isFinite(amount) || amount < 1 || amount > 100000000) {
      return NextResponse.json({ error: 'Donor name and valid amount (Rs. 1+) are required.' }, { status: 400 });
    }

    if (donorPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(donorPan)) {
      return NextResponse.json({ error: 'Please enter a valid 10-character PAN (e.g., ABCDE1234F) or leave blank.' }, { status: 400 });
    }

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
          amount_inr: amount,
          utr_reference: utr,
          payment_gateway: paymentGateway,
          status: 'pending',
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
        amount_inr: amount,
        utr_reference: utr,
        payment_gateway: paymentGateway,
        status: 'pending'
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, mode: 'supabase', donation: data });
  } catch {
    return NextResponse.json({ error: 'Could not record donation.' }, { status: 500 });
  }
}
