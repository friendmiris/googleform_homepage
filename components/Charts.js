'use client';
import { useState } from 'react';
// 원그래프(도넛) — 슬라이스는 최대 8색(검증된 팔레트), 넘치면 "기타"로 합친다. 색은 항목 순서대로 고정.
const SLOTS = 8;

function arcPath(cx, cy, r, a0, a1) {
  const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function foldBars(bars) {
  const live = bars.filter((b) => b.n > 0);
  if (live.length <= SLOTS) return live;
  const head = live.slice(0, SLOTS - 1);
  const rest = live.slice(SLOTS - 1);
  return [...head, { name: `기타 (${rest.length}개 항목)`, n: rest.reduce((s, b) => s + b.n, 0) }];
}

export function Donut({ bars, denom, bind, unit = '명' }) {
  const items = foldBars(bars);
  const sum = items.reduce((s, b) => s + b.n, 0);
  if (!sum) return <div className="mute">아직 데이터가 없어요.</div>;
  const pct = (n) => Math.round((n / denom) * 100);
  const R = 62, C = 80, W = 30;
  let acc = -Math.PI / 2;
  const segs = items.map((b, i) => {
    const a0 = acc, a1 = acc + (b.n / sum) * Math.PI * 2;
    acc = a1;
    return { b, i, a0, a1 };
  });
  return (
    <div className="donutwrap">
      <svg className="donut" viewBox="0 0 160 160" role="img" aria-label="원그래프">
        {segs.length === 1 ? (
          <circle cx={C} cy={C} r={R} fill="none" stroke={`var(--series-1)`} strokeWidth={W} {...bind(`${items[0].name}: ${items[0].n}${unit} (${pct(items[0].n)}%)`)} />
        ) : (
          segs.map(({ b, i, a0, a1 }) => (
            <path key={i} d={arcPath(C, C, R, a0, a1 - 0.0001)} fill="none" stroke={`var(--series-${i + 1})`} strokeWidth={W} className="slice" {...bind(`${b.name}: ${b.n}${unit} (${pct(b.n)}%)`)} />
          ))
        )}
        {/* 조각 사이 2px 틈 */}
        {segs.length > 1 && segs.map(({ i, a0 }) => {
          const x = C + (R - W / 2 - 1) * Math.cos(a0), y = C + (R - W / 2 - 1) * Math.sin(a0);
          const x2 = C + (R + W / 2 + 1) * Math.cos(a0), y2 = C + (R + W / 2 + 1) * Math.sin(a0);
          return <line key={'g' + i} x1={x} y1={y} x2={x2} y2={y2} stroke="var(--card, #fff)" strokeWidth="2" />;
        })}
        <text x={C} y={C - 2} textAnchor="middle" className="dn">{denom}</text>
        <text x={C} y={C + 15} textAnchor="middle" className="dl">{unit === '명' ? '응답' : unit}</text>
      </svg>
      <div className="legend">
        {items.map((b, i) => (
          <div className="lg" key={i} {...bind(`${b.name}: ${b.n}${unit} (${pct(b.n)}%)`)}>
            <i style={{ background: `var(--series-${i + 1})` }} />
            <span className="ln" title={b.name}>{b.name}</span>
            <span className="lv">{b.n}{unit} · {pct(b.n)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const MEDAL = ['🥇', '🥈', '🥉'];

// 순위별: 많은 순으로 1등부터. 같은 수는 같은 등수. items = [{name, n}]
export function RankList({ items, denom, bind, unit = '명', limit = 10 }) {
  const [all, setAll] = useState(false);
  const sorted = [...items].filter((b) => b.n > 0).sort((a, b) => b.n - a.n);
  if (!sorted.length) return <div className="mute">아직 데이터가 없어요.</div>;
  let prev = null, rank = 0;
  const rows = sorted.map((b, i) => {
    if (b.n !== prev) { rank = i + 1; prev = b.n; }
    return { ...b, rank };
  });
  const max = rows[0].n;
  const shown = all ? rows : rows.slice(0, limit);
  const pct = (n) => (denom ? Math.round((n / denom) * 100) : 0);
  return (
    <div className="ranklist">
      {shown.map((b, i) => (
        <div className={'rk' + (b.rank <= 3 ? ' top' : '')} key={i} {...bind(`${b.rank}위 ${b.name}: ${b.n}${unit} (${pct(b.n)}%)`)}>
          <div className="rn">{MEDAL[b.rank - 1] || b.rank}</div>
          <div className="rb">
            <div className="rt" title={b.name}>{b.name}</div>
            <div className="rbar"><i style={{ width: `${(b.n / max) * 100}%` }} /></div>
          </div>
          <div className="rv">{b.n}{unit} · {pct(b.n)}%</div>
        </div>
      ))}
      {rows.length > limit && (
        <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setAll(!all)}>{all ? '접기' : `전체 ${rows.length}개 보기`}</button>
      )}
    </div>
  );
}

// 같은 답은 합쳐서 {name, n} 으로 (공백·대소문자 무시)
export function groupAnswers(list) {
  const m = new Map();
  for (const t of list) {
    const key = String(t).replace(/\s+/g, ' ').trim().toLowerCase();
    if (!key) continue;
    const g = m.get(key);
    if (g) g.n++; else m.set(key, { name: String(t).replace(/\s+/g, ' ').trim(), n: 1 });
  }
  return [...m.values()];
}

export function Seg({ value, onChange, opts = [['bar', '막대'], ['pie', '원'], ['rank', '순위별']] }) {
  return (
    <div className="seg" role="tablist" aria-label="보기 방식">
      {opts.map(([k, label]) => (
        <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)} role="tab" aria-selected={value === k}>{label}</button>
      ))}
    </div>
  );
}
