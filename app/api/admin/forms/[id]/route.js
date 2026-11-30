import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { getForm, saveForm, deleteForm } from '@/lib/store';
import { normalizeForm, cleanSlug } from '@/lib/schema';

export const dynamic = 'force-dynamic';
const unauthorized = () => NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 });

export async function GET(_req, { params }) {
  if (!(await isAdmin())) return unauthorized();
  const { id } = await params;
  const form = await getForm(id);
  if (!form) return NextResponse.json({ error: '없는 폼이에요.' }, { status: 404 });
  return NextResponse.json({ form });
}

export async function PUT(req, { params }) {
  if (!(await isAdmin())) return unauthorized();
  const { id } = await params;
  try {
    const cur = await getForm(id);
    if (!cur) return NextResponse.json({ error: '없는 폼이에요.' }, { status: 404 });
    const body = await req.json();
    const data = normalizeForm(body.data);
    const slug = cleanSlug(body.slug) || cur.slug;
    const form = await saveForm({ id, slug, data });
    return NextResponse.json({ form });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE(_req, { params }) {
  if (!(await isAdmin())) return unauthorized();
  const { id } = await params;
  await deleteForm(id);
  return NextResponse.json({ ok: true });
}
