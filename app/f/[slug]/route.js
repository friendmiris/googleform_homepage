import { getFormBySlug } from '@/lib/store';
import { buildHtml } from '@/lib/exportHtml';

export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  const { slug } = await params;
  const rec = await getFormBySlug(slug);
  if (!rec) {
    return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:sans-serif;text-align:center;padding:80px 20px"><h2>없는 폼이에요</h2>', {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
  const html = buildHtml({ ...rec.data, version: rec.version }, { submitUrl: `/api/submit/${rec.id}` });
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
