import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { generateForm, aiAvailable } from '@/lib/ai';
import { normalizeForm, lintForm } from '@/lib/schema';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 });
  return NextResponse.json({ available: aiAvailable() });
}

export async function POST(req) {
  if (!(await isAdmin())) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 });
  try {
    const { instruction, current } = await req.json();
    if (!instruction || String(instruction).trim().length < 2) {
      return NextResponse.json({ error: '어떤 폼인지 말로 적어주세요.' }, { status: 400 });
    }
    const form = await generateForm(String(instruction).slice(0, 8000), current ? normalizeForm(current) : null);
    return NextResponse.json({ form, warnings: lintForm(form) });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
