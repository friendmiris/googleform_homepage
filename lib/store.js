// 저장소: Supabase 환경변수가 있으면 Supabase, 없으면 ./data/db.json (로컬 개발용)
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
export const usingSupabase = !!(SB_URL && SB_KEY);

// ---------- 파일 저장소 ----------
const DB_PATH = path.join(process.cwd(), 'data', 'db.json');

function readDb() {
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch {
    return { forms: [], responses: [] };
  }
}
function writeDb(db) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_PATH);
}

// ---------- Supabase REST ----------
async function sb(pathAndQuery, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${SB_URL}/rest/v1/${pathAndQuery}`, {
    method,
    headers: {
      apikey: SB_KEY,
      // 예전 방식(eyJ...)의 service_role 키는 Bearer 로도 보내고, 새 방식(sb_secret_...) 키는 apikey 로만 보낸다
      ...(SB_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SB_KEY}` } : {}),
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const fromRow = (r) => ({
  id: r.id,
  slug: r.slug,
  version: r.version,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  data: r.data,
});

// ---------- 공개 API ----------
export function newId() {
  return crypto.randomBytes(5).toString('hex');
}

export async function listForms() {
  if (usingSupabase) {
    const rows = await sb('forms?select=*&order=updated_at.desc');
    const counts = {};
    const rs = await sb('responses?select=form_id&limit=100000');
    for (const r of rs) counts[r.form_id] = (counts[r.form_id] || 0) + 1;
    return rows.map((r) => ({ ...fromRow(r), responseCount: counts[r.id] || 0 }));
  }
  const db = readDb();
  return db.forms
    .slice()
    .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1))
    .map((f) => ({ ...f, responseCount: db.responses.filter((r) => r.formId === f.id).length }));
}

export async function getForm(id) {
  if (usingSupabase) {
    const rows = await sb(`forms?id=eq.${encodeURIComponent(id)}&select=*`);
    return rows[0] ? fromRow(rows[0]) : null;
  }
  return readDb().forms.find((f) => f.id === id) || null;
}

export async function getFormBySlug(slug) {
  if (usingSupabase) {
    const rows = await sb(`forms?slug=eq.${encodeURIComponent(slug)}&select=*`);
    return rows[0] ? fromRow(rows[0]) : null;
  }
  return readDb().forms.find((f) => f.slug === slug) || null;
}

// 새 폼 만들기 또는 저장. 저장할 때마다 version 이 1씩 올라간다.
export async function saveForm({ id, slug, data }) {
  const now = new Date().toISOString();
  const existing = id ? await getForm(id) : null;
  const clash = await getFormBySlug(slug);
  if (clash && clash.id !== (existing?.id || id)) throw new Error('이미 쓰고 있는 주소(slug)예요.');

  if (usingSupabase) {
    if (existing) {
      const rows = await sb(`forms?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: { slug, data, version: existing.version + 1, updated_at: now },
      });
      return fromRow(rows[0]);
    }
    const rows = await sb('forms', {
      method: 'POST',
      prefer: 'return=representation',
      body: { id: id || newId(), slug, data, version: 1, created_at: now, updated_at: now },
    });
    return fromRow(rows[0]);
  }

  const db = readDb();
  if (existing) {
    const i = db.forms.findIndex((f) => f.id === id);
    db.forms[i] = { ...existing, slug, data, version: existing.version + 1, updatedAt: now };
    writeDb(db);
    return db.forms[i];
  }
  const rec = { id: id || newId(), slug, data, version: 1, createdAt: now, updatedAt: now };
  db.forms.push(rec);
  writeDb(db);
  return rec;
}

export async function deleteForm(id) {
  if (usingSupabase) {
    await sb(`forms?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    return;
  }
  const db = readDb();
  db.forms = db.forms.filter((f) => f.id !== id);
  db.responses = db.responses.filter((r) => r.formId !== id);
  writeDb(db);
}

export async function addResponse(formId, resp) {
  const rec = { id: crypto.randomUUID(), formId, createdAt: new Date().toISOString(), ...resp };
  if (usingSupabase) {
    await sb('responses', {
      method: 'POST',
      body: {
        id: rec.id,
        form_id: formId,
        answers: rec.answers,
        readable: rec.readable,
        outcome: rec.outcome,
        form_version: rec.formVersion,
        created_at: rec.createdAt,
      },
    });
    return rec;
  }
  const db = readDb();
  db.responses.push(rec);
  writeDb(db);
  return rec;
}

export async function listResponses(formId, limit = 5000) {
  if (usingSupabase) {
    const rows = await sb(
      `responses?form_id=eq.${encodeURIComponent(formId)}&select=*&order=created_at.desc&limit=${limit}`,
    );
    return rows.map((r) => ({
      id: r.id,
      formId: r.form_id,
      answers: r.answers,
      readable: r.readable,
      outcome: r.outcome,
      formVersion: r.form_version,
      createdAt: r.created_at,
    }));
  }
  return readDb()
    .responses.filter((r) => r.formId === formId)
    .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
    .slice(0, limit);
}

export async function deleteResponse(formId, responseId) {
  if (usingSupabase) {
    await sb(`responses?id=eq.${encodeURIComponent(responseId)}&form_id=eq.${encodeURIComponent(formId)}`, {
      method: 'DELETE',
    });
    return;
  }
  const db = readDb();
  db.responses = db.responses.filter((r) => !(r.id === responseId && r.formId === formId));
  writeDb(db);
}

export async function clearResponses(formId) {
  if (usingSupabase) {
    await sb(`responses?form_id=eq.${encodeURIComponent(formId)}`, { method: 'DELETE' });
    return;
  }
  const db = readDb();
  db.responses = db.responses.filter((r) => r.formId !== formId);
  writeDb(db);
}
