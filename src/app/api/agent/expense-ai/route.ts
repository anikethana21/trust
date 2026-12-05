import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedTrustee } from '@/lib/auth';
import { parseExpenseNaturalLanguage, summarizeExpensesForTrustees } from '@/lib/aiAgent';

export async function POST(req: NextRequest) {
  const trustee = await getAuthenticatedTrustee();
  if (!trustee) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();

    if (body.action === 'parse') {
      if (!body.note || typeof body.note !== 'string') {
        return NextResponse.json({ error: 'Expense note is required.' }, { status: 400 });
      }
      const parsed = await parseExpenseNaturalLanguage({
        note: body.note,
        categories: Array.isArray(body.categories) ? body.categories : []
      });
      return NextResponse.json({ ok: true, row: parsed });
    }

    if (body.action === 'insights') {
      const expenses = Array.isArray(body.expenses) ? body.expenses : [];
      const summary = await summarizeExpensesForTrustees(expenses);
      return NextResponse.json({ ok: true, summary });
    }

    return NextResponse.json({ error: 'Unknown expense AI action.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Expense AI assistant unavailable.' }, { status: 500 });
  }
}
