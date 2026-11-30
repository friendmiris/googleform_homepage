import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { listForms, saveForm, newId, usingSupabase } from '@/lib/store';
import { normalizeForm, genSlug, cleanSlug } from '@/lib/schema';

export const dynamic = 'force-dynamic';
const unauthorized = () => NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 });

export async function GET() {
  if (!(await isAdmin())) return unauthorized();
  try {
    const forms = await listForms();
    return NextResponse.json({ forms, storage: usingSupabase ? 'supabase' : 'file' });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// 새 폼 만들기 (data 가 있으면 가져오기/복제, 없으면 빈 폼)
export async function POST(req) {
  if (!(await isAdmin())) return unauthorized();
  try {
    const body = await req.json().catch(() => ({}));
    const data = normalizeForm(body.data || {});
    if (!body.data) data.title = body.title || '새 폼';
    let slug = cleanSlug(body.slug) || genSlug();
    const rec = await saveForm({ id: newId(), slug, data }).catch(async (e) => {
      if (String(e.message).includes('주소')) return saveForm({ id: newId(), slug: genSlug(), data });
      throw e;
    });
    return NextResponse.json({ form: rec });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
