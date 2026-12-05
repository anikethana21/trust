import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedTrustee } from '@/lib/auth';
import { draftTrustDocument, type TrustDocType } from '@/lib/aiAgent';

const ALLOWED_DOC_TYPES: TrustDocType[] = [
  'event_report',
  '80g_receipt_letter',
  'circular_invitation',
  'volunteer_appreciation'
];

export async function POST(req: NextRequest) {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const docType: TrustDocType = ALLOWED_DOC_TYPES.includes(body.docType) ? body.docType : 'event_report';
    const notes = String(body.notes || '').trim();
    if (!notes) {
      return NextResponse.json({ error: 'Please enter notes or details for the document.' }, { status: 400 });
    }
    const langMode = body.langMode === 'kn' ? 'kn' : body.langMode === 'both' ? 'both' : 'en';

    const result = await draftTrustDocument({
      docType,
      notes,
      langMode,
      address: body.address,
      phone: body.phone,
      email: body.email
    });

    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json({ error: 'Document drafter unavailable.' }, { status: 500 });
  }
}
