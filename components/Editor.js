'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, TopBar, useToast, getTabParam, ConfirmBtn } from './api';
import CondEditor from './CondEditor';
import Combos from './Combos';
import Publish from './Publish';
import Dashboard from './Dashboard';
import TextTab from './TextTab';
import { Q_TYPES, CHOICE_TYPES, lintForm, nextId, normalizeForm } from '@/lib/schema';
import { buildHtml } from '@/lib/exportHtml';

const typeLabel = (t) => Q_TYPES.find((x) => x.type === t)?.label || t;

function usedIds(f) {
  const s = new Set(f.retired || []);
  f.questions.forEach((q) => {
    s.add(q.id);
    (q.options || []).forEach((o) => s.add(o.id));
  });
  f.outcomes.forEach((o) => s.add(o.id));
  return s;
}

// 문항 하나를 지울 때 그 문항을 쓰던 조건도 같이 정리한다. 정리한 조건 개수를 돌려준다.
function stripRulesFor(f, qid) {
  let n = 0;
  const strip = (c) => {
    if (!c) return null;
    const rules = c.rules.filter((r) => {
      if (r.q === qid) {
        n++;
        return false;
      }
      return true;
    });
    return rules.length ? { ...c, rules } : null;
  };
  f.questions.forEach((q) => (q.showIf = strip(q.showIf)));
  f.outcomes.forEach((o) => (o.when = strip(o.when)));
  return n;
}

export default function Editor({ id }) {
  const [rec, setRec] = useState(null);
  const [form, setForm] = useState(null);
  const [slug, setSlug] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('text');
  const [open, setOpen] = useState({});
  const [aiText, setAiText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiFresh, setAiFresh] = useState(false);
  const [aiAvail, setAiAvail] = useState(null);
  const [toast, toastNode] = useToast();
  const [previewDoc, setPreviewDoc] = useState('');
  const formRef = useRef(null);
  formRef.current = form;

  useEffect(() => {
    const t = getTabParam();
    if (['text', 'edit', 'combos', 'publish', 'dashboard'].includes(t)) setTab(t);
    api(`/api/admin/forms/${id}`)
      .then((j) => {
        setRec(j.form);
        setForm(j.form.data);
        setSlug(j.form.slug);
      })
      .catch((e) => toast(e.message, 'err'));
    api('/api/admin/generate').then((j) => setAiAvail(j.available)).catch(() => setAiAvail(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const warn = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // 미리보기는 입력이 잠깐 멈추면 갱신
  useEffect(() => {
    if (!form || !rec) return;
    const t = setTimeout(() => setPreviewDoc(buildHtml({ ...form, version: rec.version }, { preview: true })), 350);
    return () => clearTimeout(t);
  }, [form, rec]);

  const mut = useCallback((fn) => {
    setForm((f) => {
      const c = structuredClone(f);
      fn(c);
      return c;
    });
    setDirty(true);
  }, []);

  const warnings = useMemo(() => (form ? lintForm(form) : []), [form]);

  const save = useCallback(async () => {
    if (!formRef.current) return;
    setSaving(true);
    try {
      const j = await api(`/api/admin/forms/${id}`, { method: 'PUT', body: { slug, data: formRef.current } });
      setRec(j.form);
      setForm(j.form.data);
      setSlug(j.form.slug);
      setDirty(false);
      toast(`저장했어요 (v${j.form.version})`);
    } catch (e) {
      toast(e.message, 'err');
    }
    setSaving(false);
  }, [id, slug, toast]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  if (!form) {
    return (
      <>
        <TopBar />
        <div className="page empty">불러오는 중…</div>
        {toastNode}
      </>
    );
  }

  // ---------- 문항 조작 ----------
  function addQuestion(type) {
    mut((f) => {
      const used = usedIds(f);
      const qid = nextId('q', used);
      used.add(qid);
      const q = { id: qid, type, label: '', help: '', required: false, options: [], showIf: null };
      if (CHOICE_TYPES.includes(type)) {
        for (let i = 0; i < 2; i++) {
          const oid = nextId('o', used);
          used.add(oid);
          q.options.push({ id: oid, label: '' });
        }
      }
      if (type === 'scale') Object.assign(q, { min: 1, max: 5, minLabel: '', maxLabel: '' });
      if (type === 'number') Object.assign(q, { min: null, max: null });
      f.questions.push(q);
      setOpen((o) => ({ ...o, [qid]: true }));
    });
  }

  function patchQ(qid, p) {
    mut((f) => Object.assign(f.questions.find((q) => q.id === qid), p));
  }

  function changeType(qid, type) {
    mut((f) => {
      const q = f.questions.find((x) => x.id === qid);
      const removed = stripRulesFor(f, qid);
      q.type = type;
      if (CHOICE_TYPES.includes(type) && q.options.length === 0) {
        const used = usedIds(f);
        for (let i = 0; i < 2; i++) {
          const oid = nextId('o', used);
          used.add(oid);
          q.options.push({ id: oid, label: '' });
        }
      }
      if (type === 'scale') Object.assign(q, { min: 1, max: 5, minLabel: '', maxLabel: '' });
      if (type === 'number') Object.assign(q, { min: null, max: null });
      if (removed) setTimeout(() => toast(`문항 유형이 바뀌어서 이 문항을 쓰던 조건 ${removed}개를 지웠어요.`), 0);
    });
  }

  function moveItem(key, i, d) {
    mut((f) => {
      const arr = f[key];
      const j = i + d;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    });
  }

  function deleteQ(qid) {
    const q = form.questions.find((x) => x.id === qid);
    mut((f) => {
      const t = f.questions.find((x) => x.id === qid);
      f.retired = [...(f.retired || []), qid, ...(t.options || []).map((o) => o.id)];
      f.questions = f.questions.filter((x) => x.id !== qid);
      const n = stripRulesFor(f, qid);
      if (n) setTimeout(() => toast(`삭제한 문항을 쓰던 조건 ${n}개도 함께 지웠어요.`), 0);
    });
  }

  function dupQ(i) {
    mut((f) => {
      const src = structuredClone(f.questions[i]);
      const qid = nextId('q', usedIds(f));
      src.id = qid;
      src.label = src.label + ' (복사)';
      const used = usedIds(f);
      src.options = (src.options || []).map((o) => {
        const nid = nextId('o', used);
        used.add(nid);
        return { ...o, id: nid };
      });
      src.showIf = null;
      f.questions.splice(i + 1, 0, src);
      setOpen((o) => ({ ...o, [qid]: true }));
    });
  }

  function addOption(qid) {
    mut((f) => {
      const q = f.questions.find((x) => x.id === qid);
      q.options.push({ id: nextId('o', usedIds(f)), label: '' });
    });
  }
  function delOption(qid, oid) {
    mut((f) => {
      const q = f.questions.find((x) => x.id === qid);
      q.options = q.options.filter((o) => o.id !== oid);
      f.retired = [...(f.retired || []), oid];
      const fix = (c) => {
        if (!c) return c;
        c.rules.forEach((r) => {
          if (r.q === qid && Array.isArray(r.v)) r.v = r.v.filter((x) => x !== oid);
        });
        return c;
      };
      f.questions.forEach((x) => (x.showIf = fix(x.showIf)));
      f.outcomes.forEach((o) => (o.when = fix(o.when)));
    });
  }

  // ---------- 결과 조작 ----------
  function addOutcome() {
    mut((f) => {
      const rid = nextId('r', usedIds(f));
      f.outcomes.push({ id: rid, emoji: '', title: '', body: '', linkUrl: '', linkLabel: '', when: null });
      setOpen((o) => ({ ...o, [rid]: true }));
    });
  }
  function patchO(oid, p) {
    mut((f) => Object.assign(f.outcomes.find((o) => o.id === oid), p));
  }
  function delOutcome(oid) {
    const o = form.outcomes.find((x) => x.id === oid);
    mut((f) => {
      f.retired = [...(f.retired || []), oid];
      f.outcomes = f.outcomes.filter((x) => x.id !== oid);
    });
  }
  function dupO(i) {
    mut((f) => {
      const src = structuredClone(f.outcomes[i]);
      src.id = nextId('r', usedIds(f));
      src.title = src.title + ' (복사)';
      f.outcomes.splice(i + 1, 0, src);
      setOpen((o) => ({ ...o, [src.id]: true }));
    });
  }

  // ---------- AI ----------
  async function runAi() {
    setAiBusy(true);
    try {
      const current = aiFresh ? null : form;
      const j = await api('/api/admin/generate', { method: 'POST', body: { instruction: aiText, current } });
      mut((f) => {
        const next = j.form;
        next.closed = f.closed;
        next.retired = [...new Set([...(f.retired || []), ...f.questions.map((q) => q.id), ...f.questions.flatMap((q) => (q.options || []).map((o) => o.id)), ...f.outcomes.map((o) => o.id)])];
        // AI 가 같은 id 를 다시 쓰는 건 정상(수정)이라 retired 에서는 빼준다
        const keep = new Set([...next.questions.map((q) => q.id), ...next.questions.flatMap((q) => q.options.map((o) => o.id)), ...next.outcomes.map((o) => o.id)]);
        next.retired = next.retired.filter((x) => !keep.has(x));
        Object.keys(f).forEach((k) => delete f[k]);
        Object.assign(f, next);
      });
      setAiText('');
      toast('적용했어요. 미리보기에서 확인하고 저장하세요.');
    } catch (e) {
      toast(e.message, 'err');
    }
    setAiBusy(false);
  }

  const TABS = [
    ['text', '텍스트로 만들기'],
    ['edit', '세부 편집'],
    ['combos', `경우의 수 점검${warnings.some((w) => w.level === 'error') ? ' ⚠' : ''}`],
    ['dashboard', '대시보드'],
    ['publish', '배포·내보내기'],
  ];

  return (
    <>
      <TopBar>
        {dirty && <span className="badge warn">저장 안 됨</span>}
        <a className="btn sm" href={`/f/${slug}`} target="_blank" rel="noreferrer">공개 페이지</a>
        <button className="btn primary" onClick={save} disabled={saving || !dirty}>
          {saving ? '저장 중…' : '저장'}
        </button>
      </TopBar>
      <div className="page">
        <div className="row" style={{ marginBottom: 6 }}>
          <a href="/admin" className="sub" style={{ textDecoration: 'none' }}>← 목록</a>
          <h1 className="h1 grow" style={{ fontSize: 22 }}>{form.title || '(제목 없음)'}</h1>
          <span className="mute">v{rec.version} · /f/{slug}</span>
        </div>
        <div className="tabs">
          {TABS.map(([k, label]) => (
            <button
              key={k}
              className={'tab' + (tab === k ? ' on' : '')}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'text' && (
          <TextTab
            form={form}
            version={rec.version}
            previewDoc={previewDoc}
            onApply={(next) => mut((f) => { Object.keys(f).forEach((k) => delete f[k]); Object.assign(f, next); })}
          />
        )}

        {tab === 'edit' && (
          <div className="editor">
            <div>
              {/* AI */}
              <div className="card aibox sect">
                <div className="h2">✨ 말로 만들기 · 말로 고치기</div>
                {aiAvail === false ? (
                  <div className="notice info">
                    AI 키(<code>GEMINI_API_KEY</code> 또는 <code>ANTHROPIC_API_KEY</code>)가 설정되어 있지 않아요. 지금은 아래에서 <b>텍스트로 만들기</b> 탭에 바로 적거나, 아래에서 직접 편집할 수 있어요.
                  </div>
                ) : (
                  <div className="stack">
                    <textarea
                      className="txt"
                      rows={4}
                      value={aiText}
                      onChange={(e) => setAiText(e.target.value)}
                      placeholder={
                        form.questions.length
                          ? '예) 3번 문항 뒤에 "참여 동기"를 묻는 긴 글 문항을 넣고, 직장인이 아니면 보이지 않게 해줘.'
                          : '예) 청년 프로그램 신청 폼. 학생/직장인/취준생 중 고르게 하고, 학생이면 학년을 물어봐. 학생+의지 4 이상이면 "캠퍼스 반", 직장인이면 "퇴근 후 반", 나머지는 일반 안내 결과를 보여줘.'
                      }
                    />
                    <div className="row">
                      <button className="btn primary" disabled={aiBusy || aiText.trim().length < 2} onClick={runAi}>
                        {aiBusy ? '만드는 중…' : form.questions.length && !aiFresh ? '이대로 고치기' : '이대로 만들기'}
                      </button>
                      {form.questions.length > 0 && (
                        <label className="row" style={{ gap: 6, cursor: 'pointer' }}>
                          <input type="checkbox" checked={aiFresh} onChange={(e) => setAiFresh(e.target.checked)} />
                          <span className="sub">지금 폼은 무시하고 처음부터 새로 만들기</span>
                        </label>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {warnings.length > 0 && (
                <div className={'notice ' + (warnings.some((w) => w.level === 'error') ? 'err' : 'warn')} style={{ marginBottom: 18 }}>
                  <b>확인이 필요해요</b>
                  <ul>
                    {warnings.slice(0, 8).map((w, i) => (
                      <li key={i}>{w.msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 기본 설정 */}
              <div className="card sect">
                <div className="h2">기본 설정</div>
                <div className="stack">
                  <label className="field">
                    <span className="lab">폼 제목</span>
                    <input className="inp" value={form.title} onChange={(e) => mut((f) => (f.title = e.target.value))} />
                  </label>
                  <label className="field">
                    <span className="lab">설명</span>
                    <textarea className="txt" rows={2} value={form.description} onChange={(e) => mut((f) => (f.description = e.target.value))} />
                  </label>
                  <div className="row">
                    <div>
                      <span className="lab">보여주는 방식</span>
                      <div className="row" style={{ gap: 6 }}>
                        <button className={'chip' + (form.layout === 'step' ? ' on' : '')} onClick={() => mut((f) => (f.layout = 'step'))}>한 문항씩</button>
                        <button className={'chip' + (form.layout === 'flow' ? ' on' : '')} onClick={() => mut((f) => (f.layout = 'flow'))}>이어서 아래로</button>
                        <button className={'chip' + (form.layout === 'page' ? ' on' : '')} onClick={() => mut((f) => (f.layout = 'page'))}>한 페이지에 전부</button>
                      </div>
                    </div>
                    <div>
                      <span className="lab">대표 색</span>
                      <input type="color" value={form.accent} onChange={(e) => mut((f) => (f.accent = e.target.value))} style={{ width: 52, height: 34, border: '1px solid var(--line)', borderRadius: 8, padding: 2, background: '#fff' }} />
                    </div>
                    <div>
                      <span className="lab">제출 버튼 문구</span>
                      <input className="inp sm" style={{ width: 120 }} value={form.submitLabel} onChange={(e) => mut((f) => (f.submitLabel = e.target.value))} />
                    </div>
                    <div>
                      <span className="lab">응답 받기</span>
                      <button className={'chip' + (!form.closed ? ' on' : '')} onClick={() => mut((f) => (f.closed = !f.closed))}>
                        {form.closed ? '마감됨 (눌러서 다시 열기)' : '받는 중 (눌러서 마감)'}
                      </button>
                    </div>
                  </div>
                  <label className="field">
                    <span className="lab">결과 조건에 안 걸릴 때 마무리 문구</span>
                    <input className="inp" value={form.thanksMessage} onChange={(e) => mut((f) => (f.thanksMessage = e.target.value))} />
                  </label>
                </div>
              </div>

              {/* 문항 */}
              <div className="sect">
                <div className="h2">
                  문항 <span className="badge">{form.questions.length}</span>
                </div>
                {form.questions.length === 0 && <div className="card empty" style={{ padding: 28 }}>아직 문항이 없어요. 위에서 말로 만들거나, 아래 버튼으로 추가하세요.</div>}
                {form.questions.map((q, i) => {
                  const isOpen = !!open[q.id];
                  return (
                    <div className="qcard" key={q.id}>
                      <div className="qhead" onClick={() => setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))}>
                        <span className="qnum">{i + 1}</span>
                        <span className="qtitle">{q.label || <span className="mute">(질문 문구를 입력하세요)</span>}</span>
                        {q.showIf && <span className="badge blue">조건부</span>}
                        {q.required && <span className="badge">필수</span>}
                        <span className="badge">{typeLabel(q.type)}</span>
                        <span className="row nowrap" style={{ gap: 2 }} onClick={(e) => e.stopPropagation()}>
                          <button className="btn sm icon" title="위로" onClick={() => moveItem('questions', i, -1)} disabled={i === 0}>↑</button>
                          <button className="btn sm icon" title="아래로" onClick={() => moveItem('questions', i, 1)} disabled={i === form.questions.length - 1}>↓</button>
                          <button className="btn sm icon" title="복제" onClick={() => dupQ(i)}>⧉</button>
                          <ConfirmBtn className="btn sm icon danger" title="삭제" askLabel="정말?" onConfirm={() => deleteQ(q.id)}>🗑</ConfirmBtn>
                        </span>
                      </div>
                      {isOpen && (
                        <div className="qbody">
                          <div className="row">
                            <select className="sel" value={q.type} onChange={(e) => changeType(q.id, e.target.value)}>
                              {Q_TYPES.map((t) => (
                                <option key={t.type} value={t.type}>{t.label}</option>
                              ))}
                            </select>
                            <label className="row" style={{ gap: 6, cursor: 'pointer' }}>
                              <input type="checkbox" checked={q.required} onChange={(e) => patchQ(q.id, { required: e.target.checked })} />
                              필수 문항
                            </label>
                            <span className="mute">ID: {q.id} (결과 문구에 {'{{' + q.id + '}}'} 로 답변 넣기)</span>
                          </div>
                          <label className="field">
                            <span className="lab">질문 문구</span>
                            <input className="inp" value={q.label} onChange={(e) => patchQ(q.id, { label: e.target.value })} />
                          </label>
                          <label className="field">
                            <span className="lab">보조 설명 (선택)</span>
                            <input className="inp" value={q.help} onChange={(e) => patchQ(q.id, { help: e.target.value })} />
                          </label>

                          {CHOICE_TYPES.includes(q.type) && (
                            <div>
                              <span className="lab">선택지</span>
                              {q.options.map((o, oi) => (
                                <div className="optrow" key={o.id}>
                                  <span className="mute" style={{ width: 28 }}>{oi + 1}.</span>
                                  <input
                                    className="inp"
                                    value={o.label}
                                    autoFocus={o.label === '' && oi === q.options.length - 1 && isOpen && false}
                                    onChange={(e) =>
                                      mut((f) => {
                                        f.questions.find((x) => x.id === q.id).options.find((x) => x.id === o.id).label = e.target.value;
                                      })
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        addOption(q.id);
                                      }
                                    }}
                                  />
                                  <button className="btn sm icon danger" onClick={() => delOption(q.id, o.id)} title="선택지 삭제">✕</button>
                                </div>
                              ))}
                              <button className="btn sm" style={{ marginTop: 8 }} onClick={() => addOption(q.id)}>+ 선택지 추가</button>
                            </div>
                          )}
                          {q.type === 'scale' && (
                            <div className="row">
                              <label className="field"><span className="lab">시작</span><input className="inp sm" style={{ width: 70 }} type="number" value={q.min} onChange={(e) => patchQ(q.id, { min: Number(e.target.value) })} /></label>
                              <label className="field"><span className="lab">끝</span><input className="inp sm" style={{ width: 70 }} type="number" value={q.max} onChange={(e) => patchQ(q.id, { max: Math.min(Number(e.target.value), q.min + 10) })} /></label>
                              <label className="field"><span className="lab">시작 쪽 이름</span><input className="inp sm" style={{ width: 130 }} value={q.minLabel || ''} onChange={(e) => patchQ(q.id, { minLabel: e.target.value })} /></label>
                              <label className="field"><span className="lab">끝 쪽 이름</span><input className="inp sm" style={{ width: 130 }} value={q.maxLabel || ''} onChange={(e) => patchQ(q.id, { maxLabel: e.target.value })} /></label>
                            </div>
                          )}
                          {q.type === 'number' && (
                            <div className="row">
                              <label className="field"><span className="lab">최솟값</span><input className="inp sm" style={{ width: 100 }} type="number" value={q.min ?? ''} onChange={(e) => patchQ(q.id, { min: e.target.value === '' ? null : Number(e.target.value) })} /></label>
                              <label className="field"><span className="lab">최댓값</span><input className="inp sm" style={{ width: 100 }} type="number" value={q.max ?? ''} onChange={(e) => patchQ(q.id, { max: e.target.value === '' ? null : Number(e.target.value) })} /></label>
                            </div>
                          )}
                          {(q.type === 'text' || q.type === 'longtext' || q.type === 'number') && (
                            <label className="field">
                              <span className="lab">입력칸 안내 문구 (선택)</span>
                              <input className="inp" value={q.placeholder || ''} onChange={(e) => patchQ(q.id, { placeholder: e.target.value })} />
                            </label>
                          )}

                          <CondEditor
                            title="🔀 이 문항을 보여주는 조건"
                            emptyText="조건 없음 → 항상 보여요"
                            cond={q.showIf}
                            pool={form.questions.slice(0, i)}
                            onChange={(c) => patchQ(q.id, { showIf: c })}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="typegrid">
                  <div className="lab" style={{ gridColumn: '1 / -1' }}>+ 문항 추가 — 유형을 고르세요</div>
                  {Q_TYPES.map((t) => (
                    <button key={t.type} className="typebtn" onClick={() => addQuestion(t.type)}>
                      <span className="ti">{t.icon}</span>
                      <span><b>{t.label}</b><br /><span className="mute">{t.hint}</span></span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 결과 */}
              <div className="sect">
                <div className="h2">
                  경우의 수별 결과 <span className="badge">{form.outcomes.length}</span>
                </div>
                <div className="notice info" style={{ marginBottom: 10 }}>
                  제출하면 <b>위에서부터 차례로 조건을 확인해서, 처음 맞는 결과 하나</b>를 보여줘요. 조건이 많이 붙은(구체적인) 결과를 위에, 조건이 없는 <b>기본 결과</b>는 맨 아래에 두세요.
                </div>
                {form.outcomes.map((o, i) => {
                  const isOpen = !!open[o.id];
                  return (
                    <div className="qcard" key={o.id}>
                      <div className="qhead" onClick={() => setOpen((x) => ({ ...x, [o.id]: !x[o.id] }))}>
                        <span className="qnum r">{i + 1}</span>
                        <span className="qtitle">{o.emoji} {o.title || <span className="mute">(결과 제목을 입력하세요)</span>}</span>
                        {o.when ? <span className="badge blue">조건 {o.when.rules.length}개</span> : <span className="badge warn">기본 결과</span>}
                        <span className="row nowrap" style={{ gap: 2 }} onClick={(e) => e.stopPropagation()}>
                          <button className="btn sm icon" onClick={() => moveItem('outcomes', i, -1)} disabled={i === 0}>↑</button>
                          <button className="btn sm icon" onClick={() => moveItem('outcomes', i, 1)} disabled={i === form.outcomes.length - 1}>↓</button>
                          <button className="btn sm icon" onClick={() => dupO(i)}>⧉</button>
                          <ConfirmBtn className="btn sm icon danger" askLabel="정말?" onConfirm={() => delOutcome(o.id)}>🗑</ConfirmBtn>
                        </span>
                      </div>
                      {isOpen && (
                        <div className="qbody">
                          <div className="row nowrap">
                            <label className="field"><span className="lab">이모지</span><input className="inp" style={{ width: 70, textAlign: 'center' }} value={o.emoji} onChange={(e) => patchO(o.id, { emoji: e.target.value })} /></label>
                            <label className="field grow"><span className="lab">결과 제목</span><input className="inp" value={o.title} onChange={(e) => patchO(o.id, { title: e.target.value })} /></label>
                          </div>
                          <label className="field">
                            <span className="lab">결과 내용</span>
                            <textarea className="txt" rows={4} value={o.body} onChange={(e) => patchO(o.id, { body: e.target.value })} />
                            {form.questions.length > 0 && (
                              <span className="row" style={{ gap: 6, marginTop: 6 }}>
                                <span className="mute">답변 끼워넣기:</span>
                                {form.questions.map((q) => (
                                  <button type="button" key={q.id} className="chip" title={q.label} onClick={() => patchO(o.id, { body: o.body + '{{' + q.id + '}}' })}>
                                    {'{{' + q.id + '}}'}
                                  </button>
                                ))}
                              </span>
                            )}
                          </label>
                          <div className="row nowrap">
                            <label className="field grow"><span className="lab">버튼 링크 (선택, https://…)</span><input className="inp" value={o.linkUrl} onChange={(e) => patchO(o.id, { linkUrl: e.target.value })} /></label>
                            <label className="field" style={{ width: 150 }}><span className="lab">버튼 문구</span><input className="inp" value={o.linkLabel} onChange={(e) => patchO(o.id, { linkLabel: e.target.value })} /></label>
                          </div>
                          <CondEditor
                            title="🎯 이 결과가 나오는 조건"
                            emptyText="조건 없음 → 항상 이 결과 (맨 아래에 두세요)"
                            cond={o.when}
                            pool={form.questions}
                            onChange={(c) => patchO(o.id, { when: c })}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="addbar">
                  <button className="btn sm" onClick={addOutcome}>+ 결과 추가</button>
                </div>
              </div>
            </div>

            <div className="preview-wrap">
              <div className="row" style={{ marginBottom: 8 }}>
                <span className="h2" style={{ margin: 0 }}>미리보기</span>
                <span className="mute">직접 눌러서 경우의 수를 확인해 보세요</span>
              </div>
              <iframe className="preview-frame" title="미리보기" srcDoc={previewDoc} />
            </div>
          </div>
        )}

        {tab === 'combos' && <Combos form={form} warnings={warnings} />}
        {tab === 'dashboard' && <Dashboard id={id} form={form} />}
        {tab === 'publish' && <Publish rec={rec} form={form} slug={slug} setSlug={(s) => { setSlug(s); setDirty(true); }} dirty={dirty} toast={toast} />}
      </div>
      {toastNode}
    </>
  );
}
