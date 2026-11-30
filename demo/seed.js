import { parseText, EXAMPLE_TEXT } from '../lib/textform.js';

export function sampleForm() {
  return parseText(EXAMPLE_TEXT).form;
}

// 대시보드가 비어 보이지 않게, 같은 규칙으로 만든 예시 응답
export function sampleResponses(form, FF, now = Date.now(), count = 34, salt = 0, prefix = 'seed') {
  let seed = 20261130 + salt * 7919;
  const rnd = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const names = ['김민수', '이서연', '박지훈', '최유나', '정하늘', '한도윤', '오지아', '윤재현'];
  const wishes = ['토요일 오전이면 좋겠어요', '친구랑 같이 참여하고 싶어요', '', '', '초보자도 괜찮은지 궁금해요'];
  const out = [];
  for (let n = 0; n < count; n++) {
    const a = {};
    for (const q of form.questions) {
      if (!FF.evalCond(q.showIf, a)) continue;
      if (q.type === 'single' || q.type === 'select') a[q.id] = pick(q.options).id;
      else if (q.type === 'multi') { const o = q.options.filter(() => rnd() < 0.45).map((x) => x.id); if (o.length) a[q.id] = o; }
      else if (q.type === 'scale') a[q.id] = Math.min(q.max, Math.max(q.min, Math.round(2 + rnd() * 3)));
      else if (q.type === 'number') a[q.id] = Math.round((q.min ?? 0) + rnd() * ((q.max ?? 60) - (q.min ?? 0)));
      else if (q.type === 'text') a[q.id] = pick(names);
      else if (q.type === 'longtext') { const w = pick(wishes); if (w) a[q.id] = w; }
    }
    const o = FF.pickOutcome(form, a);
    const readable = {};
    for (const q of form.questions) if (a[q.id] !== undefined) readable[q.id] = FF.readable(q, a[q.id]);
    const day = Math.floor(Math.pow(rnd(), 1.6) * 14);
    const t = new Date(now - day * 86400000 - Math.floor(rnd() * 12 * 3600000));
    out.push({ id: prefix + '-' + n, answers: a, readable, outcome: o ? o.id : null, formVersion: 1, createdAt: t.toISOString() });
  }
  return out;
}
