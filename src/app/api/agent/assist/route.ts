import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedTrustee } from '@/lib/auth';
import { assistMissingFields, type AssistEntityType, type AssistMode } from '@/lib/aiAgent';

const ALLOWED_TYPES: AssistEntityType[] = ['hero', 'stat', 'category', 'post', 'diary'];
const ALLOWED_MODES: AssistMode[] = ['missing', 'polish', 'en_to_kn', 'kn_to_en'];

export async function POST(req: NextRequest) {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { entityType, fields, mode } = await req.json();
    if (!ALLOWED_TYPES.includes(entityType) || !fields || typeof fields !== 'object') {
      return NextResponse.json({ error: 'Invalid assist request.' }, { status: 400 });
    }

    const sanitized: Record<string, string> = {};
    for (const [k, v] of Object.entries(fields)) {
      sanitized[k] = typeof v === 'string' ? v : String(v ?? '');
    }

    const assistMode: AssistMode = ALLOWED_MODES.includes(mode) ? mode : 'missing';
    const result = await assistMissingFields({
      entityType,
      fields: sanitized,
      mode: assistMode
    });

    return NextResponse.json({
      ok: true,
      fields: result.fields,
      generatedKeys: result.generatedKeys,
      mode: result.mode
    });
  } catch {
    return NextResponse.json({ error: 'AI assist unavailable.' }, { status: 500 });
  }
}
