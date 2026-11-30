// 폼 스키마: 정의 · 정규화 · 점검 (서버/클라이언트 공용)

export const Q_TYPES = [
  { type: 'single', label: '객관식', hint: '보기 중 하나만 고르기', icon: '◉' },
  { type: 'multi', label: '체크박스', hint: '보기 중 여러 개 고르기', icon: '☑' },
  { type: 'select', label: '드롭다운', hint: '목록을 펼쳐서 하나 고르기', icon: '▾' },
  { type: 'text', label: '주관식 (단답)', hint: '짧게 한 줄로 쓰기', icon: '✎' },
  { type: 'longtext', label: '주관식 (서술)', hint: '길게 여러 줄로 쓰기', icon: '¶' },
  { type: 'number', label: '숫자', hint: '나이·인원수 같은 숫자', icon: '#' },
  { type: 'scale', label: '척도', hint: '1~5점 같은 점수 매기기', icon: '★' },
  { type: 'date', label: '날짜', hint: '달력에서 날짜 고르기', icon: '📅' },
];
export const CHOICE_TYPES = ['single', 'multi', 'select'];
export const NUM_TYPES = ['number', 'scale'];

export const OP_LABELS = {
  eq: '이다',
  neq: '아니다',
  in: '다음 중 하나',
  nin: '다음 중 어느 것도 아님',
  has: '포함한다',
  nhas: '포함하지 않는다',
  hasAll: '다음을 모두 포함',
  gt: '보다 크다',
  gte: '이상이다',
  lt: '미만이다',
  lte: '이하이다',
  answered: '답했다',
  empty: '답하지 않았다',
};

export function opsFor(type) {
  if (type === 'single' || type === 'select') return ['eq', 'neq', 'in', 'nin', 'answered', 'empty'];
  if (type === 'multi') return ['has', 'nhas', 'in', 'hasAll', 'answered', 'empty'];
  if (type === 'number' || type === 'scale') return ['eq', 'gt', 'gte', 'lt', 'lte', 'answered', 'empty'];
  return ['answered', 'empty'];
}

export function opNeedsValue(op) {
  return op !== 'answered' && op !== 'empty';
}
export function opIsList(op) {
  return op === 'in' || op === 'nin' || op === 'hasAll';
}

export function emptyForm() {
  return {
    title: '새 폼',
    description: '',
    layout: 'step',
    accent: '#2f6bff',
    submitLabel: '제출',
    thanksMessage: '응답해 주셔서 감사합니다.',
    closed: false,
    questions: [],
    outcomes: [],
    retired: [],
  };
}

const str = (v, d = '') => (typeof v === 'string' ? v : v == null ? d : String(v));
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

// prefix 로 시작하는 id 중 가장 큰 번호 + 1. 지운 id 도 used 에 넣어두면 다시 쓰지 않는다.
export function nextId(prefix, used) {
  let max = 0;
  for (const id of used) {
    if (typeof id === 'string' && id.startsWith(prefix)) {
      const n = parseInt(id.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return prefix + (max + 1);
}

function normCond(raw, qmap) {
  if (!raw || typeof raw !== 'object') return null;
  const rules = [];
  for (const r of Array.isArray(raw.rules) ? raw.rules : []) {
    if (!r || typeof r !== 'object') continue;
    const q = qmap.get(str(r.q));
    if (!q) continue;
    let is = str(r.is, 'eq');
    if (!OP_LABELS[is]) is = 'eq';
    let v = r.v;
    if (CHOICE_TYPES.includes(q.type)) {
      const mapOne = (x) => {
        const s = str(x);
        const byId = q.options.find((o) => o.id === s);
        if (byId) return byId.id;
        const byLabel = q.options.find((o) => o.label === s);
        return byLabel ? byLabel.id : s;
      };
      v = Array.isArray(v) ? v.map(mapOne) : mapOne(v);
    }
    if (opIsList(is) && !Array.isArray(v)) v = v == null || v === '' ? [] : [v];
    if (!opIsList(is) && Array.isArray(v)) v = v[0];
    rules.push({ q: q.id, is, v: opNeedsValue(is) ? v : null });
  }
  if (!rules.length) return null;
  return { match: raw.match === 'any' ? 'any' : 'all', rules };
}

export function normalizeForm(raw) {
  const base = emptyForm();
  const src = raw && typeof raw === 'object' ? raw : {};
  const f = {
    title: str(src.title, base.title).slice(0, 200) || base.title,
    description: str(src.description).slice(0, 2000),
    layout: src.layout === 'page' ? 'page' : src.layout === 'flow' ? 'flow' : 'step',
    accent: /^#[0-9a-fA-F]{6}$/.test(str(src.accent)) ? src.accent : base.accent,
    submitLabel: str(src.submitLabel, base.submitLabel).slice(0, 30) || base.submitLabel,
    thanksMessage: str(src.thanksMessage, base.thanksMessage).slice(0, 2000),
    closed: !!src.closed,
    questions: [],
    outcomes: [],
    retired: (Array.isArray(src.retired) ? src.retired : []).filter((x) => typeof x === 'string').slice(0, 1000),
  };

  const used = new Set();
  const qmap = new Map();
  const rawQs = Array.isArray(src.questions) ? src.questions.slice(0, 200) : [];
  for (const rq of rawQs) {
    if (!rq || typeof rq !== 'object') continue;
    const type = Q_TYPES.some((t) => t.type === rq.type) ? rq.type : 'text';
    let id = str(rq.id);
    if (!ID_RE.test(id) || used.has(id)) id = nextId('q', used);
    used.add(id);
    const q = {
      id,
      type,
      label: str(rq.label).slice(0, 300),
      help: str(rq.help).slice(0, 500),
      required: !!rq.required,
      options: [],
      showIf: null,
    };
    if (CHOICE_TYPES.includes(type)) {
      const oused = new Set();
      for (const ro of Array.isArray(rq.options) ? rq.options.slice(0, 100) : []) {
        const isObj = ro && typeof ro === 'object';
        const label = str(isObj ? ro.label : ro).slice(0, 200);
        let oid = isObj ? str(ro.id) : '';
        if (!ID_RE.test(oid) || oused.has(oid)) oid = nextId('o', oused);
        oused.add(oid);
        q.options.push({ id: oid, label });
      }
    }
    if (type === 'scale') {
      const min = Number.isFinite(+rq.min) ? Math.trunc(+rq.min) : 1;
      let max = Number.isFinite(+rq.max) ? Math.trunc(+rq.max) : 5;
      if (max <= min) max = min + 1;
      if (max - min > 20) max = min + 20;
      q.min = min;
      q.max = max;
      q.minLabel = str(rq.minLabel).slice(0, 40);
      q.maxLabel = str(rq.maxLabel).slice(0, 40);
    }
    if (type === 'number') {
      q.min = rq.min === '' || rq.min == null || !Number.isFinite(+rq.min) ? null : +rq.min;
      q.max = rq.max === '' || rq.max == null || !Number.isFinite(+rq.max) ? null : +rq.max;
    }
    if (type === 'text' || type === 'longtext' || type === 'number') {
      q.placeholder = str(rq.placeholder).slice(0, 100);
    }
    q._showIf = rq.showIf;
    f.questions.push(q);
    qmap.set(id, q);
  }
  for (const q of f.questions) {
    q.showIf = normCond(q._showIf, qmap);
    delete q._showIf;
  }

  const oused = new Set();
  for (const ro of (Array.isArray(src.outcomes) ? src.outcomes : []).slice(0, 300)) {
    if (!ro || typeof ro !== 'object') continue;
    let id = str(ro.id);
    if (!ID_RE.test(id) || oused.has(id)) id = nextId('r', oused);
    oused.add(id);
    const link = str(ro.linkUrl).trim();
    f.outcomes.push({
      id,
      emoji: str(ro.emoji).slice(0, 8),
      title: str(ro.title).slice(0, 200),
      body: str(ro.body).slice(0, 5000),
      linkUrl: /^https?:\/\//i.test(link) ? link.slice(0, 500) : '',
      linkLabel: str(ro.linkLabel).slice(0, 60),
      when: normCond(ro.when, qmap),
    });
  }
  return f;
}

// 만든 사람이 알아두면 좋은 문제점 목록
export function lintForm(form) {
  const out = [];
  const idx = new Map(form.questions.map((q, i) => [q.id, i]));
  form.questions.forEach((q, i) => {
    const name = `${i + 1}번 문항`;
    if (!q.label.trim()) out.push({ level: 'warn', msg: `${name}: 질문 문구가 비어 있어요.` });
    if (CHOICE_TYPES.includes(q.type)) {
      if (q.options.length < 2) out.push({ level: 'warn', msg: `${name}: 선택지가 2개 미만이에요.` });
      if (q.options.some((o) => !o.label.trim())) out.push({ level: 'warn', msg: `${name}: 비어 있는 선택지가 있어요.` });
    }
    for (const r of q.showIf?.rules || []) {
      const j = idx.get(r.q);
      if (j === undefined) out.push({ level: 'error', msg: `${name}: 없는 문항을 조건으로 쓰고 있어요.` });
      else if (j >= i) out.push({ level: 'error', msg: `${name}: 자기보다 뒤에 있는 문항(${j + 1}번)을 조건으로 쓸 수 없어요. 순서를 바꿔주세요.` });
      else checkRuleValue(form, r, name, out);
    }
  });
  form.outcomes.forEach((o, i) => {
    const name = `결과 ${i + 1}`;
    if (!o.title.trim() && !o.body.trim()) out.push({ level: 'warn', msg: `${name}: 제목과 내용이 모두 비어 있어요.` });
    for (const r of o.when?.rules || []) {
      if (!idx.has(r.q)) out.push({ level: 'error', msg: `${name}: 없는 문항을 조건으로 쓰고 있어요.` });
      else checkRuleValue(form, r, name, out);
    }
  });
  const defIdx = form.outcomes.findIndex((o) => !o.when);
  if (defIdx >= 0 && defIdx < form.outcomes.length - 1) {
    out.push({ level: 'warn', msg: `결과 ${defIdx + 1}은(는) 조건이 없어서 항상 맞아요. 아래에 있는 결과는 절대 보이지 않아요. 맨 아래로 옮겨주세요.` });
  }
  return out;
}

function checkRuleValue(form, r, name, out) {
  const q = form.questions.find((x) => x.id === r.q);
  if (!q || !CHOICE_TYPES.includes(q.type) || !opNeedsValue(r.is)) return;
  const vals = Array.isArray(r.v) ? r.v : [r.v];
  for (const v of vals) {
    if (!q.options.some((o) => o.id === v)) {
      out.push({ level: 'error', msg: `${name}: 조건에 삭제된 선택지가 남아 있어요. 조건을 다시 골라주세요.` });
      return;
    }
  }
}

export function genSlug() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

export function cleanSlug(s) {
  return str(s)
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}
