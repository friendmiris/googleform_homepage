'use client';
import { CHOICE_TYPES, OP_LABELS, opsFor, opNeedsValue, opIsList } from '@/lib/schema';

const short = (s, n = 22) => (s && s.length > n ? s.slice(0, n) + '…' : s || '(제목 없음)');

function defaultValue(q, op) {
  if (!opNeedsValue(op)) return null;
  if (CHOICE_TYPES.includes(q.type)) {
    if (opIsList(op)) return q.options[0] ? [q.options[0].id] : [];
    return q.options[0]?.id ?? '';
  }
  if (q.type === 'scale') return q.min;
  return 0;
}

function ValueEditor({ q, rule, onChange }) {
  if (!opNeedsValue(rule.is)) return null;
  if (CHOICE_TYPES.includes(q.type)) {
    if (opIsList(rule.is)) {
      const cur = Array.isArray(rule.v) ? rule.v : [];
      return (
        <span className="row" style={{ gap: 6 }}>
          {q.options.map((o) => {
            const on = cur.includes(o.id);
            return (
              <button
                type="button"
                key={o.id}
                className={'chip' + (on ? ' on' : '')}
                onClick={() => onChange(on ? cur.filter((x) => x !== o.id) : [...cur, o.id])}
              >
                {o.label || '(빈 선택지)'}
              </button>
            );
          })}
        </span>
      );
    }
    const known = q.options.some((o) => o.id === rule.v);
    return (
      <select className="sel sm" value={rule.v ?? ''} onChange={(e) => onChange(e.target.value)}>
        {!known && <option value={rule.v ?? ''}>⚠ 삭제된 선택지</option>}
        {q.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label || '(빈 선택지)'}
          </option>
        ))}
      </select>
    );
  }
  if (q.type === 'scale') {
    const vals = [];
    for (let i = q.min; i <= q.max; i++) vals.push(i);
    return (
      <select className="sel sm" value={rule.v ?? q.min} onChange={(e) => onChange(Number(e.target.value))}>
        {vals.map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
    );
  }
  return (
    <input
      className="inp sm"
      style={{ width: 90 }}
      type="number"
      value={rule.v ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
    />
  );
}

// cond: {match, rules} | null,  pool: 조건으로 쓸 수 있는 문항 목록
export default function CondEditor({ cond, pool, onChange, title, emptyText }) {
  const rules = cond?.rules || [];

  function setRules(next, match = cond?.match || 'all') {
    onChange(next.length ? { match, rules: next } : null);
  }
  function addRule() {
    const q = pool[0];
    if (!q) return;
    const op = opsFor(q.type)[0];
    setRules([...rules, { q: q.id, is: op, v: defaultValue(q, op) }]);
  }
  function patch(i, p) {
    setRules(rules.map((r, k) => (k === i ? { ...r, ...p } : r)));
  }

  return (
    <div className="cond">
      <div className="row" style={{ marginBottom: rules.length ? 6 : 0 }}>
        <span className="cond-title">{title}</span>
        {rules.length > 1 && (
          <select className="sel sm" value={cond.match} onChange={(e) => setRules(rules, e.target.value)}>
            <option value="all">아래를 모두 만족할 때</option>
            <option value="any">아래 중 하나라도 만족할 때</option>
          </select>
        )}
        {rules.length === 0 && <span className="mute">{emptyText}</span>}
        <span className="spacer" />
        <button type="button" className="btn sm" onClick={addRule} disabled={!pool.length} title={pool.length ? '' : '조건으로 쓸 앞쪽 문항이 없어요'}>
          + 조건 추가
        </button>
      </div>
      {rules.map((r, i) => {
        const q = pool.find((x) => x.id === r.q);
        return (
          <div className="rule" key={i}>
            <select
              className="sel sm"
              value={r.q}
              onChange={(e) => {
                const nq = pool.find((x) => x.id === e.target.value);
                const op = opsFor(nq.type)[0];
                patch(i, { q: nq.id, is: op, v: defaultValue(nq, op) });
              }}
            >
              {!q && <option value={r.q}>⚠ 없는 문항</option>}
              {pool.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id.toUpperCase()}. {short(p.label)}
                </option>
              ))}
            </select>
            {q && (
              <>
                <select
                  className="sel sm"
                  value={r.is}
                  onChange={(e) => {
                    const op = e.target.value;
                    const next = { is: op };
                    if (opIsList(op) !== opIsList(r.is) || !opNeedsValue(op)) next.v = defaultValue(q, op);
                    else if (opNeedsValue(op) && r.v == null) next.v = defaultValue(q, op);
                    patch(i, next);
                  }}
                >
                  {opsFor(q.type).map((op) => (
                    <option key={op} value={op}>{OP_LABELS[op]}</option>
                  ))}
                </select>
                <ValueEditor q={q} rule={r} onChange={(v) => patch(i, { v })} />
              </>
            )}
            <button type="button" className="btn sm icon danger" onClick={() => setRules(rules.filter((_, k) => k !== i))} title="이 조건 삭제">
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
}
