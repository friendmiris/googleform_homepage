import { NextResponse } from 'next/server';
import { checkPassword, issueSession, clearSession, isAdmin, passwordConfigured } from '@/lib/auth';

export const dynamic = 'force-dynamic';
let failures = 0;

export async function GET() {
  return NextResponse.json({ admin: await isAdmin(), configured: passwordConfigured() });
}

export async function POST(req) {
  if (!passwordConfigured()) {
    return NextResponse.json({ error: '서버에 ADMIN_PASSWORD 환경변수가 설정되지 않았어요.' }, { status: 500 });
  }
  const { password } = await req.json().catch(() => ({}));
  if (!checkPassword(password)) {
    failures++;
    await new Promise((r) => setTimeout(r, Math.min(failures, 5) * 500)); // 무차별 대입 완화
    return NextResponse.json({ error: '비밀번호가 맞지 않아요.' }, { status: 401 });
  }
  failures = 0;
  await issueSession();
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearSession();
  return NextResponse.json({ ok: true });
}
