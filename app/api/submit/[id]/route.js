import { NextResponse } from 'next/server';
import { getForm, addResponse } from '@/lib/store';

export const dynamic = 'force-dynamic';

// 단독 HTML(다른 주소에 배포한 것)에서도 응답을 보낼 수 있도록 CORS 허용
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (body, status = 200) => NextResponse.json(body, { status, headers: CORS });

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req, { params }) {
  const { id } = await params;
  try {
    const raw = await req.text();
    if (raw.length > 100_000) return json({ error: '응답이 너무 커요.' }, 413);
    const body = JSON.parse(raw);
    const rec = await getForm(id);
    if (!rec) return json({ error: '없는 폼이에요.' }, 404);
    const form = rec.data;
    if (form.closed) return json({ error: '마감된 폼이에요.' }, 403);

    // 알고 있는 문항 id 의 답만, 길이를 제한해서 저장
    const ids = new Set(form.questions.map((q) => q.id));
    const clip = (v) => (typeof v === 'string' ? v.slice(0, 5000) : v);
    const answers = {};
    const readable = {};
    for (const [k, v] of Object.entries(body.answers || {})) {
      if (!ids.has(k)) continue;
      answers[k] = Array.isArray(v) ? v.slice(0, 100).map(clip) : clip(v);
    }
    for (const [k, v] of Object.entries(body.readable || {})) {
      if (ids.has(k)) readable[k] = String(v).slice(0, 5000);
    }
    const outcome = form.outcomes.some((o) => o.id === body.outcome) ? body.outcome : null;
    await addResponse(id, { answers, readable, outcome, formVersion: Number(body.formVersion) || rec.version });
    return json({ ok: true });
  } catch (e) {
    return json({ error: '저장하지 못했어요.' }, 400);
  }
}
