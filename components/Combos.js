'use client';
import { useMemo, useState } from 'react';
import { LOGIC_SRC } from '@/lib/runtimeSource';

const short = (s, n = 16) => (s && s.length > n ? s.slice(0, n) + '…' : s || '(제목 없음)');

// 경우의 수를 전부 돌려보고 "어떤 답변 조합 → 어떤 결과"인지 표로 보여준다.
export default function Combos({ form, warnings }) {
  // 체험판(아티팩트)은 eval 이 막힐 수 있어서, 미리 심어둔 전역 FF 가 있으면 그걸 쓴다.
  const FF = useMemo(() => (typeof window !== 'undefined' && window.FF) || new Function(LOGIC_SRC + ';return FF;')(), []);
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(100);

  const run = useMemo(() => FF.enumerate(form, 3000), [FF, form]);
  const qmap = useMemo(() => new Map(form.questions.map((q, i) => [q.id, { q, i }])), [form]);
  const omap = useMemo(() => new Map(form.outcomes.map((o, i) => [o.id, { o, i }])), [form]);

  const counts = {};
  run.rows.forEach((r) => {
    const k = r.outcome || '__none';
    counts[k] = (counts[k] || 0) + 1;
  });
  const total = run.rows.length;
  const unreachable = form.outcomes.filter((o) => !counts[o.id]);
  const hasApprox = form.questions.some((q) => q.type === 'multi' || q.type === 'number');

  const rows = run.rows.filter((r) => filter === 'all' || (filter === '__none' ? !r.outcome : r.outcome === filter));

  function pathText(r) {
    if (!r.path.length) return '(문항 없음)';
    return r.path
      .map((p) => {
        const { q, i } = qmap.get(p.q);
        const val = p.v === undefined ? '무응답' : FF.readable(q, p.v) || '무응답';
        return `${i + 1}. ${short(q.label)}: ${val}`;
      })
      .join('  →  ');
  }

  if (!form.questions.length) return <div className="card empty">문항을 먼저 만들어 주세요.</div>;

  return (
    <div className="stack">
      <div className="notice info">
        <b>경우의 수 점검표</b> — 문항에 답할 수 있는 조합을 전부 시뮬레이션해서, 각 조합이 어떤 결과로 이어지는지 보여줘요. 의도한 결과가 나오는지, 아무 결과도 안 나오는 구멍이 없는지 확인하세요.
        {hasApprox && <div style={{ marginTop: 4 }}>복수 선택은 “하나만 고른 경우 / 전부 고른 경우”, 숫자는 조건에 쓰인 기준값 앞뒤만 점검해요.</div>}
        {run.truncated && <div style={{ marginTop: 4 }}>⚠ 경우의 수가 너무 많아서 앞쪽 {total}개까지만 점검했어요.</div>}
      </div>

      {warnings.length > 0 && (
        <div className={'notice ' + (warnings.some((w) => w.level === 'error') ? 'err' : 'warn')}>
          <b>확인이 필요한 부분</b>
          <ul>{warnings.map((w, i) => <li key={i}>{w.msg}</li>)}</ul>
        </div>
      )}

      <div className="card">
        <div className="h2">결과별 도달 경우의 수 <span className="badge">총 {total}가지</span></div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>결과</th><th>경우의 수</th><th>비율</th><th></th></tr>
            </thead>
            <tbody>
              {form.outcomes.map((o, i) => (
                <tr key={o.id}>
                  <td>{i + 1}. {o.emoji} {o.title || '(제목 없음)'}</td>
                  <td>{counts[o.id] || 0}</td>
                  <td>{total ? Math.round(((counts[o.id] || 0) / total) * 100) : 0}%</td>
                  <td>
                    {!counts[o.id] ? <span className="badge err">도달 불가</span> : <button className="btn sm" onClick={() => { setFilter(o.id); setLimit(100); }}>경로 보기</button>}
                  </td>
                </tr>
              ))}
              <tr>
                <td>{form.outcomes.length ? '어떤 결과에도 안 걸림 (마무리 문구만 표시)' : '결과를 만들지 않음 (마무리 문구만 표시)'}</td>
                <td>{counts.__none || 0}</td>
                <td>{total ? Math.round(((counts.__none || 0) / total) * 100) : 0}%</td>
                <td>
                  {counts.__none ? (
                    <>
                      {form.outcomes.length > 0 && <span className="badge warn">구멍</span>} <button className="btn sm" onClick={() => { setFilter('__none'); setLimit(100); }}>경로 보기</button>
                    </>
                  ) : null}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        {unreachable.length > 0 && (
          <div className="notice warn" style={{ marginTop: 10 }}>
            도달할 수 없는 결과: {unreachable.map((o) => o.title || '(제목 없음)').join(', ')} — 위쪽 결과의 조건이 먼저 걸리거나, 조건이 서로 모순일 수 있어요.
          </div>
        )}
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <div className="h2 grow" style={{ margin: 0 }}>답변 경로 목록</div>
          <select className="sel" value={filter} onChange={(e) => { setFilter(e.target.value); setLimit(100); }}>
            <option value="all">전체</option>
            {form.outcomes.map((o, i) => <option key={o.id} value={o.id}>{i + 1}. {o.title || '(제목 없음)'}</option>)}
            <option value="__none">결과 없음</option>
          </select>
        </div>
        <div className="table-wrap" style={{ maxHeight: 520 }}>
          <table className="tbl">
            <thead><tr><th style={{ width: 50 }}>#</th><th>답변 경로</th><th>결과</th></tr></thead>
            <tbody>
              {rows.slice(0, limit).map((r, i) => (
                <tr key={i}>
                  <td className="mute">{i + 1}</td>
                  <td>{pathText(r)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.outcome ? <span className="badge blue">{omap.get(r.outcome).i + 1}. {short(omap.get(r.outcome).o.title, 12)}</span> : <span className="badge warn">없음</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > limit && (
          <div className="pager">
            <span className="mute">{rows.length}개 중 {limit}개 표시</span>
            <button className="btn sm" onClick={() => setLimit(limit + 200)}>더 보기</button>
          </div>
        )}
      </div>
    </div>
  );
}
