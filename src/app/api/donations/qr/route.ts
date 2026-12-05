import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req.headers);
    const rate = checkRateLimit(`qr:${ip}`, 40, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Too many QR requests.' }, { status: 429 });
    }

    const sp = req.nextUrl.searchParams;
    const upiId = (sp.get('upi') || 'panchajanya@upi').trim().slice(0, 80);
    const payeeName = (sp.get('name') || 'Shree Paanchajanya Charitable Trust').trim().slice(0, 80);
    const note = (sp.get('note') || 'Seva Donation').trim().slice(0, 80);
    const rawAmount = Number(sp.get('amount') || 0);

    const params = new URLSearchParams({
      pa: upiId,
      pn: payeeName,
      cu: 'INR',
      tn: note
    });
    if (Number.isFinite(rawAmount) && rawAmount > 0 && rawAmount <= 10000000) {
      params.set('am', rawAmount.toFixed(2));
    }

    const upiUrl = `upi://pay?${params.toString()}`;
    const qrDataUrl = await QRCode.toDataURL(upiUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#042419',
        light: '#fffdf7'
      }
    });

    return NextResponse.json({ ok: true, upiUrl, qrDataUrl });
  } catch {
    return NextResponse.json({ error: 'Failed to generate UPI QR code' }, { status: 500 });
  }
}
