import { NextRequest, NextResponse } from 'next/server';
import { answerDonorQuestion } from '@/lib/aiAgent';

export async function POST(req: NextRequest) {
  try {
    const { question, lang } = await req.json();
    if (!question || typeof question !== 'string') {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 });
    }
    const answer = await answerDonorQuestion(question, lang === 'en' ? 'en' : 'kn');
    return NextResponse.json({ answer });
  } catch {
    return NextResponse.json({ error: 'Chatbot unavailable' }, { status: 500 });
  }
}
