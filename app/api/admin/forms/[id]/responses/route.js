import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { listResponses, deleteResponse, clearResponses } from '@/lib/store';

export const dynamic = 'force-dynamic';
const unauthorized = () => NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 });

export async function GET(_req, { params }) {
  if (!(await isAdmin())) return unauthorized();
  const { id } = await params;
  const responses = await listResponses(id, 5000);
  return NextResponse.json({ responses });
}

// ?rid=... 한 건 삭제, ?all=1 전체 삭제
export async function DELETE(req, { params }) {
  if (!(await isAdmin())) return unauthorized();
  const { id } = await params;
  const url = new URL(req.url);
  if (url.searchParams.get('all') === '1') await clearResponses(id);
  else if (url.searchParams.get('rid')) await deleteResponse(id, url.searchParams.get('rid'));
  else return NextResponse.json({ error: '무엇을 지울지 알려주세요.' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
