// 대시보드 집계 (순수 함수)
import { CHOICE_TYPES } from './schema.js';

export const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fmtDateTime = (iso) => {
  const d = new Date(iso);
  return `${dayKey(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function filterByDays(responses, days, now = new Date()) {
  if (!days) return responses;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1)).getTime();
  return responses.filter((r) => new Date(r.createdAt).getTime() >= start);
}

export function kpis(responses, now = new Date()) {
  const today = dayKey(now);
  const wk = filterByDays(responses, 7, now).length;
  const todayN = responses.filter((r) => dayKey(new Date(r.createdAt)) === today).length;
  const last = responses.length ? responses.reduce((a, b) => (a.createdAt > b.createdAt ? a : b)).createdAt : null;
  return { total: responses.length, today: todayN, week: wk, last };
}

export function dailySeries(responses, days, now = new Date()) {
  const map = new Map();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    map.set(dayKey(d), { key: dayKey(d), date: d, n: 0 });
  }
  for (const r of responses) {
    const b = map.get(dayKey(new Date(r.createdAt)));
    if (b) b.n++;
  }
  return [...map.values()];
}

export function outcomeStats(form, responses) {
  const counts = new Map();
  for (const r of responses) counts.set(r.outcome || '__none', (counts.get(r.outcome || '__none') || 0) + 1);
  const rows = form.outcomes.map((o, i) => ({ id: o.id, name: `${i + 1}. ${o.emoji ? o.emoji + ' ' : ''}${o.title || '(제목 없음)'}`, n: counts.get(o.id) || 0 }));
  const known = new Set(form.outcomes.map((o) => o.id));
  let other = 0;
  for (const [k, v] of counts) if (k !== '__none' && !known.has(k)) other += v;
  if (other) rows.push({ id: '__deleted', name: '(삭제된 결과)', n: other });
  if (counts.get('__none')) rows.push({ id: '__none', name: '결과 없음', n: counts.get('__none') });
  return rows;
}

const median = (a) => {
  const s = a.slice().sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function questionStats(form, responses) {
  return form.questions.map((q, idx) => {
    const vals = [];
    for (const r of responses) {
      const v = r.answers?.[q.id];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
      vals.push({ v, r });
    }
    const base = { q, idx, answered: vals.length, total: responses.length };
    if (CHOICE_TYPES.includes(q.type)) {
      const counts = new Map(q.options.map((o) => [o.id, 0]));
      let deleted = 0;
      for (const { v } of vals) {
        for (const id of Array.isArray(v) ? v : [v]) {
          if (counts.has(id)) counts.set(id, counts.get(id) + 1);
          else deleted++;
        }
      }
      const bars = q.options.map((o) => ({ name: o.label || '(빈 선택지)', n: counts.get(o.id) }));
      if (deleted) bars.push({ name: '(삭제된 선택지)', n: deleted });
      return { ...base, kind: 'bars', bars };
    }
    if (q.type === 'scale') {
      const nums = vals.map((x) => Number(x.v)).filter((n) => Number.isFinite(n));
      const bars = [];
      for (let s = q.min; s <= q.max; s++) bars.push({ name: String(s), n: nums.filter((n) => n === s).length });
      const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
      return { ...base, kind: 'bars', bars, avg, unit: '점' };
    }
    if (q.type === 'number') {
      const nums = vals.map((x) => Number(x.v)).filter((n) => Number.isFinite(n));
      if (!nums.length) return { ...base, kind: 'bars', bars: [] };
      const min = Math.min(...nums), max = Math.max(...nums);
      const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
      const bars = [];
      if (min === max) bars.push({ name: String(min), n: nums.length });
      else {
        const bins = Math.min(6, Math.max(2, Math.ceil(Math.sqrt(nums.length))));
        const w = (max - min) / bins;
        const fmt = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
        for (let b = 0; b < bins; b++) {
          const lo = min + b * w, hi = b === bins - 1 ? max : min + (b + 1) * w;
          const n = nums.filter((x) => (b === bins - 1 ? x >= lo && x <= hi : x >= lo && x < hi)).length;
          bars.push({ name: `${fmt(lo)} ~ ${fmt(hi)}`, n });
        }
      }
      return { ...base, kind: 'bars', bars, avg, min, max, med: median(nums) };
    }
    const list = vals
      .slice()
      .sort((a, b) => (a.r.createdAt < b.r.createdAt ? 1 : -1))
      .slice(0, 30)
      .map((x) => String(x.v));
    return { ...base, kind: 'text', list };
  });
}

export function cellText(form, q, resp) {
  const v = resp.answers?.[q.id];
  if (v === undefined || v === null || v === '') return '';
  if (CHOICE_TYPES.includes(q.type)) {
    const ids = Array.isArray(v) ? v : [v];
    return ids.map((id) => q.options.find((o) => o.id === id)?.label ?? `(삭제됨:${id})`).join(', ');
  }
  return String(v);
}

export function outcomeName(form, id) {
  if (!id) return '';
  const i = form.outcomes.findIndex((o) => o.id === id);
  return i < 0 ? '(삭제된 결과)' : `${i + 1}. ${form.outcomes[i].title || '(제목 없음)'}`;
}

const csvCell = (s) => {
  let t = String(s ?? '');
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; // 엑셀 수식 주입 방지
  return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};

export function toCsv(form, responses) {
  const head = ['응답 일시', '결과', ...form.questions.map((q, i) => `${i + 1}. ${q.label}`)];
  const lines = [head.map(csvCell).join(',')];
  for (const r of responses.slice().reverse()) {
    lines.push([fmtDateTime(r.createdAt), outcomeName(form, r.outcome), ...form.questions.map((q) => cellText(form, q, r))].map(csvCell).join(','));
  }
  return '﻿' + lines.join('\r\n');
}
