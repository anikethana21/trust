import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = checkRateLimit(`order:${ip}`, 15, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Please wait ${rate.retryAfterSec}s.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const amountInr = Number(body.amount_inr || 0);
    const donorName = String(body.donor_name || '').trim().slice(0, 120);
    const donorContact = String(body.donor_contact || '').trim().slice(0, 120);
    const donorPan = String(body.donor_pan || '').trim().toUpperCase().slice(0, 10);

    if (!donorName || !Number.isFinite(amountInr) || amountInr < 1 || amountInr > 100000000) {
      return NextResponse.json({ error: 'Donor name and amount >= Rs. 1 are required.' }, { status: 400 });
    }
    if (donorPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(donorPan)) {
      return NextResponse.json({ error: 'Invalid PAN format.' }, { status: 400 });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json({
        gatewayConfigured: false,
        message: 'Razorpay gateway keys not configured yet — use instant UPI QR / UTR payment.'
      });
    }

    const amountPaise = Math.round(amountInr * 100);
    const receipt = `rcpt_spct_${Date.now()}`;
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          donor_name: donorName,
          donor_contact: donorContact,
          donor_pan: donorPan,
          trust: 'Shree Paanchajanya Charitable Trust (R)'
        }
      })
    });

    const order = await rzpRes.json();
    if (!rzpRes.ok) {
      return NextResponse.json(
        { error: order?.error?.description || 'Failed to create payment order.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      gatewayConfigured: true,
      keyId,
      order
    });
  } catch {
    return NextResponse.json({ error: 'Could not initialize payment order.' }, { status: 500 });
  }
}
