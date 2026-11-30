'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, downloadFile, ConfirmBtn } from './api';
import { Donut, Seg, RankList, groupAnswers } from './Charts';
import { filterByDays, kpis, dailySeries, outcomeStats, questionStats, cellText, outcomeName, toCsv, fmtDateTime, pad } from '@/lib/stats';

function useTip() {
  const [tip, setTip] = useState(null);
  const bind = (text) => ({
    onMouseMove: (e) => setTip({ x: Math.min(e.clientX + 14, window.innerWidth - 270), y: e.clientY + 14, text }),
    onMouseLeave: () => setTip(null),
  });
  const node = tip ? <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div> : null;
  return [bind, node];
}

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

// 가로 막대: 이름 · 막대 · 값. 막대 두께 20px, 끝만 둥글게, 값은 막대 끝에 표시
function HBars({ bars, denom, bind, unit = '명' }) {
  const max = Math.max(1, ...bars.map((b) => b.n));
  if (!bars.length) return <div className="mute">아직 데이터가 없어요.</div>;
  const nameW = Math.min(170, Math.max(40, Math.max(...bars.map((b) => [...b.name].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 14 : 8), 0))) + 6));
  return (
    <div>
      {bars.map((b, i) => (
        <div className="hbar" style={{ gridTemplateColumns: `${nameW}px 1fr` }} key={i} {...bind(`${b.name}: ${b.n}${unit} (${pct(b.n, denom)}%)`)}>
          <div className="name" title={b.name}>{b.name}</div>
          <div className="track">
            <div className="barbox"><div className="fill" style={{ width: `${(b.n / max) * 100}%`, minWidth: b.n ? 3 : 0 }} /></div>
            <div className="val">{b.n}{unit} · {pct(b.n, denom)}%</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Columns({ series, bind }) {
  const max = Math.max(1, ...series.map((s) => s.n));
  const top = max <= 4 ? max : Math.ceil(max / 4) * 4;
  const every = series.length > 40 ? 10 : series.length > 14 ? 5 : 1;
  return (
    <div>
      <div className="cols">
        {[0.5, 1].map((f) => (
          <div className="gl" key={f} style={{ bottom: `${f * 100}%` }}><span>{Math.round(top * f)}</span></div>
        ))}
        {series.map((s) => (
          <div className="col" key={s.key} {...bind(`${s.key}: ${s.n}명`)}>
            <i style={{ height: `${(s.n / top) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="xlabels">
        {series.map((s, i) => (
          <span key={s.key}>{i % every === 0 || i === series.length - 1 ? `${s.date.getMonth() + 1}/${s.date.getDate()}` : ''}</span>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard({ id, form }) {
  const [all, setAll] = useState(null);
  const [err, setErr] = useState('');
  const [days, setDays] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [bind, tipNode] = useTip();
  const [mode, setMode] = useState('bar');
  const modeOf = () => mode;
  const Chart = ({ k, bars, denom }) => (modeOf(k) === 'pie' ? <Donut bars={bars} denom={denom} bind={bind} /> : modeOf(k) === 'rank' ? <RankList items={bars} denom={denom} bind={bind} /> : <HBars bars={bars} denom={denom} bind={bind} />);

  const load = useCallback(async () => {
    try {
      setErr('');
      const j = await api(`/api/admin/forms/${id}/responses`);
      setAll(j.responses);
    } catch (e) {
      setErr(e.message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const rs = useMemo(() => (all ? filterByDays(all, days) : []), [all, days]);
  const K = useMemo(() => kpis(rs), [rs]);
  const chartDays = days && days <= 90 ? days : 30;
  const series = useMemo(() => dailySeries(all || [], chartDays), [all, chartDays]);
  const O = useMemo(() => outcomeStats(form, rs), [form, rs]);
  const Q = useMemo(() => questionStats(form, rs), [form, rs]);

  const needle = search.trim().toLowerCase();
  const tableRows = useMemo(() => {
    if (!needle) return rs;
    return rs.filter((r) => {
      const hay = [outcomeName(form, r.outcome), ...form.questions.map((q) => cellText(form, q, r))].join(' ').toLowerCase();
      return hay.includes(needle);
    });
  }, [rs, needle, form]);
  const PAGE = 20;
  const pages = Math.max(1, Math.ceil(tableRows.length / PAGE));
  const shown = tableRows.slice(page * PAGE, page * PAGE + PAGE);

  async function del(rid) {
    await api(`/api/admin/forms/${id}/responses?rid=${rid}`, { method: 'DELETE' });
    load();
  }
  async function delAll() {
    await api(`/api/admin/forms/${id}/responses?all=1`, { method: 'DELETE' });
    load();
  }

  if (err) return <div className="notice err">{err}</div>;
  if (!all) return <div className="empty">불러오는 중…</div>;

  const lastDate = K.last ? fmtDateTime(K.last) : '-';

  return (
    <div>
      <div className="filters">
        <select className="sel" value={days} onChange={(e) => { setDays(Number(e.target.value)); setPage(0); }}>
          <option value={0}>전체 기간</option>
          <option value={1}>오늘</option>
          <option value={7}>최근 7일</option>
          <option value={30}>최근 30일</option>
          <option value={90}>최근 90일</option>
        </select>
        <button className="btn" onClick={load}>↻ 새로고침</button>
        <span className="mute">그래프</span>
        <Seg value={mode} onChange={setMode} />
        {typeof window !== 'undefined' && window.__ffFake && <button className="btn" onClick={async () => { window.__ffFake(id); load(); }}>＋ 예시 응답 30건 채우기</button>}
        <span className="spacer" />
        <button className="btn" onClick={() => downloadFile(`${form.title || 'responses'}-응답.csv`, toCsv(form, rs), 'text/csv')} disabled={!rs.length}>
          ⬇ CSV (엑셀)
        </button>
      </div>
      {all.length >= 5000 && <div className="notice warn" style={{ marginBottom: 12 }}>응답이 많아 최근 5,000건까지만 집계했어요.</div>}

      <div className="kpis">
        <div className="kpi"><div className="v">{K.total}</div><div className="l">총 응답</div></div>
        <div className="kpi"><div className="v">{K.today}</div><div className="l">오늘</div></div>
        <div className="kpi"><div className="v">{K.week}</div><div className="l">최근 7일</div></div>
        <div className="kpi"><div className="v" style={{ fontSize: 20, lineHeight: '34px' }}>{lastDate}</div><div className="l">마지막 응답</div></div>
      </div>

      {all.length === 0 ? (
        <div className="card empty">
          <div style={{ fontSize: 40 }}>📭</div>
          아직 응답이 없어요. 공개 주소로 응답이 들어오면 여기에 바로 보여요.
          {typeof window !== 'undefined' && window.__ffFake && <div style={{ marginTop: 10 }}><button className="btn primary" onClick={() => { window.__ffFake(id); load(); }}>예시 응답 30건 채워서 보기</button></div>}
        </div>
      ) : (
        <>
          <div className="dgrid">
            <div className="chart-card">
              <h3>일별 응답 수</h3>
              <div className="cap">최근 {chartDays}일 · 하루에 몇 명이 응답했는지</div>
              <Columns series={series} bind={bind} />
            </div>
            <div className="chart-card">
              <div className="chead">
                <div>
                  <h3>결과 분포</h3>
                  <div className="cap">응답자가 어떤 결과를 받았는지 (총 {rs.length}명)</div>
                </div>
              </div>
              {form.outcomes.length ? <Chart k="__out" bars={O} denom={rs.length} /> : <div className="mute">이 폼에는 경우의 수별 결과가 없어요.</div>}
            </div>
          </div>

          <div className="sec-q">
            <div className="h2">문항별 응답</div>
            <div className="dgrid">
              {Q.map((s) => (
                <div className="chart-card" key={s.q.id}>
                  <div className="chead">
                  <div>
                  <h3>{s.idx + 1}. {s.q.label || '(제목 없음)'}</h3>
                  <div className="cap">
                    {s.answered}명 응답{s.q.showIf ? ' · 조건부 문항' : ''}
                    {s.avg != null && ` · 평균 ${Number.isInteger(s.avg) ? s.avg : s.avg.toFixed(2)}${s.unit || ''}`}
                    {s.med != null && ` · 중앙값 ${s.med} · 최소 ${s.min} · 최대 ${s.max}`}
                  </div>
                  </div>
                  </div>
                  {s.kind === 'bars' ? (
                    <Chart k={s.q.id} bars={s.bars} denom={s.answered} />
                  ) : s.list.length ? (
                    mode === 'rank' ? (
                      <RankList items={groupAnswers(s.list)} denom={s.list.length} bind={bind} unit="명" />
                    ) : (
                      <div className="textlist">
                        {groupAnswers(s.list).sort((x, y) => y.n - x.n).map((g, i) => (
                          <div key={i} className="gtext"><span>{g.name}</span><b>{g.n}명</b></div>
                        ))}
                      </div>
                    )
                  ) : (
                    <div className="mute">아직 응답이 없어요.</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="sec-q">
            <div className="row" style={{ marginBottom: 10 }}>
              <div className="h2 grow" style={{ margin: 0 }}>응답 목록</div>
              <input className="inp" style={{ maxWidth: 260 }} placeholder="검색 (결과·답변 내용)" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
            </div>
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>일시</th>
                    <th>결과</th>
                    {form.questions.map((q, i) => <th key={q.id} title={q.label}>{i + 1}. {q.label.length > 14 ? q.label.slice(0, 14) + '…' : q.label}</th>)}
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.createdAt)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{r.outcome ? <span className="badge blue">{outcomeName(form, r.outcome)}</span> : <span className="mute">-</span>}</td>
                      {form.questions.map((q) => {
                        const t = cellText(form, q, r);
                        return <td key={q.id}><div className="cell-clip" title={t}>{t}</div></td>;
                      })}
                      <td><ConfirmBtn className="btn sm icon danger" askLabel="정말?" title="이 응답 삭제" onConfirm={() => del(r.id)}>✕</ConfirmBtn></td>
                    </tr>
                  ))}
                  {!shown.length && <tr><td colSpan={form.questions.length + 3} className="mute">조건에 맞는 응답이 없어요.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="mute">{tableRows.length}건 · {page + 1} / {pages} 페이지</span>
              <button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button>
              <button className="btn sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>다음</button>
            </div>
            <div style={{ marginTop: 20 }}>
              <ConfirmBtn askLabel={`정말 ${all.length}건 전부 삭제?`} onConfirm={delAll}>응답 전체 삭제</ConfirmBtn>
            </div>
          </div>
        </>
      )}
      {tipNode}
    </div>
  );
}
