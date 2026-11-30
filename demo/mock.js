// 서버 없이 동작하는 가짜 백엔드. /api/... 로 가는 fetch 를 가로채서 브라우저 안에서 처리한다.
import { normalizeForm, genSlug, cleanSlug } from '../lib/schema.js';
import { sampleForm, sampleResponses } from './seed.js';

const KEY = 'ff-demo-v2';
let db = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {}
}
export function resetDb() {
  const data = sampleForm();
  const id = 'demo0001';
  const now = new Date().toISOString();
  db = {
    forms: [{ id, slug: 'apply', version: 1, createdAt: now, updatedAt: now, data }],
    responses: sampleResponses(data, window.FF).map((r) => ({ ...r, formId: id })),
  };
  persist();
}
export function getDb() {
  if (!db) db = load();
  if (!db) resetDb();
  return db;
}

const rid = () => Math.random().toString(16).slice(2, 12);
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function handle(url, method, bodyText) {
  const d = getDb();
  const path = url.split('?')[0];
  const query = new URLSearchParams(url.split('?')[1] || '');
  const body = bodyText ? JSON.parse(bodyText) : {};
  let m;

  if (path === '/api/auth') return json(method === 'GET' ? { admin: true, configured: true } : { ok: true });
  if (path === '/api/admin/generate') {
    return method === 'GET' ? json({ available: false }) : json({ error: '체험판에서는 AI 만들기를 쓸 수 없어요.' }, 500);
  }
  if (path === '/api/admin/forms') {
    if (method === 'GET') {
      const forms = d.forms.slice().sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1))
        .map((f) => ({ ...f, responseCount: d.responses.filter((r) => r.formId === f.id).length }));
      return json({ forms, storage: 'demo' });
    }
    const data = normalizeForm(body.data || {});
    if (!body.data) data.title = body.title || '새 폼';
    const now = new Date().toISOString();
    let slug = cleanSlug(body.slug) || genSlug();
    while (d.forms.some((f) => f.slug === slug)) slug = genSlug();
    const rec = { id: rid(), slug, version: 1, createdAt: now, updatedAt: now, data };
    d.forms.push(rec); persist();
    return json({ form: rec });
  }
  if ((m = path.match(/^\/api\/admin\/forms\/([^/]+)\/responses$/))) {
    const id = m[1];
    if (method === 'GET') return json({ responses: d.responses.filter((r) => r.formId === id).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)) });
    if (query.get('all') === '1') d.responses = d.responses.filter((r) => r.formId !== id);
    else d.responses = d.responses.filter((r) => !(r.formId === id && r.id === query.get('rid')));
    persist();
    return json({ ok: true });
  }
  if ((m = path.match(/^\/api\/admin\/forms\/([^/]+)$/))) {
    const i = d.forms.findIndex((f) => f.id === m[1]);
    if (i < 0) return json({ error: '없는 폼이에요.' }, 404);
    if (method === 'GET') return json({ form: d.forms[i] });
    if (method === 'DELETE') { const id = d.forms[i].id; d.forms.splice(i, 1); d.responses = d.responses.filter((r) => r.formId !== id); persist(); return json({ ok: true }); }
    const slug = cleanSlug(body.slug) || d.forms[i].slug;
    if (d.forms.some((f, k) => k !== i && f.slug === slug)) return json({ error: '이미 쓰고 있는 주소(slug)예요.' }, 400);
    d.forms[i] = { ...d.forms[i], slug, data: normalizeForm(body.data), version: d.forms[i].version + 1, updatedAt: new Date().toISOString() };
    persist();
    return json({ form: d.forms[i] });
  }
  if ((m = path.match(/^\/api\/submit\/([^/]+)$/))) {
    const f = d.forms.find((x) => x.id === m[1]);
    if (!f) return json({ error: '없는 폼이에요.' }, 404);
    if (f.data.closed) return json({ error: '마감된 폼이에요.' }, 403);
    const ids = new Set(f.data.questions.map((q) => q.id));
    const answers = {}, readable = {};
    for (const [k, v] of Object.entries(body.answers || {})) if (ids.has(k)) answers[k] = v;
    for (const [k, v] of Object.entries(body.readable || {})) if (ids.has(k)) readable[k] = String(v);
    const outcome = f.data.outcomes.some((o) => o.id === body.outcome) ? body.outcome : null;
    d.responses.push({ id: rid(), formId: f.id, answers, readable, outcome, formVersion: f.version, createdAt: new Date().toISOString() });
    persist();
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

export function installFetchShim() {
  const real = window.fetch.bind(window);
  window.fetch = (input, opts = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('/api/')) return handle(url, (opts.method || 'GET').toUpperCase(), opts.body);
    return real(input, opts);
  };
}

export function addFake(formId, n = 30) {
  const d = getDb();
  const f = d.forms.find((x) => x.id === formId);
  if (!f) return 0;
  const salt = d.responses.length + 1;
  const rows = sampleResponses(f.data, window.FF, Date.now(), n, salt, 'fake' + salt).map((r) => ({ ...r, formId, formVersion: f.version }));
  d.responses.push(...rows);
  persist();
  return rows.length;
}
