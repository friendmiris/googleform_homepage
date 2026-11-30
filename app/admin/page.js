'use client';
import { useEffect, useState } from 'react';
import { api, TopBar, useToast, downloadFile, nav, ConfirmBtn } from '@/components/api';
import { parseText, formToText, EXAMPLE_TEXT } from '@/lib/textform';

const fmt = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};

export default function AdminHome() {
  const [forms, setForms] = useState(null);
  const [storage, setStorage] = useState('');
  const [toast, toastNode] = useToast();
  const [quick, setQuick] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);

  async function load() {
    const j = await api('/api/admin/forms');
    setForms(j.forms);
    setStorage(j.storage);
  }
  useEffect(() => {
    load().catch((e) => toast(e.message, 'err'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create(data, title) {
    try {
      const j = await api('/api/admin/forms', { method: 'POST', body: { data, title } });
      nav(`/admin/forms/${j.form.id}`);
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  async function createFromText() {
    const r = parseText(quick);
    if (r.errors.length) return toast(`${r.errors[0].line}번째 줄: ${r.errors[0].msg}`, 'err');
    if (!r.form.questions.length) return toast('문항이 하나도 없어요. "1. 질문 [객관식]" 처럼 적어 주세요.', 'err');
    await create(r.form, r.form.title);
  }

  async function remove(f) {
    await api(`/api/admin/forms/${f.id}`, { method: 'DELETE' });
    load();
  }

  return (
    <>
      <TopBar />
      <div className="page">
        <div className="row" style={{ marginBottom: 16 }}>
          <h1 className="h1 grow">내가 만든 폼</h1>
          <button className="btn" onClick={() => setQuickOpen((o) => !o)}>{quickOpen ? '닫기' : '✍️ 텍스트로 바로 만들기'}</button>
          <button className="btn primary" onClick={() => create(null, '새 폼')}>+ 빈 폼</button>
        </div>

        {quickOpen && (
          <div className="card sect">
            <div className="h2">여기에 문항을 적고 누르면 바로 폼이 만들어져요</div>
            <textarea className="txt code textform" style={{ minHeight: 280 }} value={quick} onChange={(e) => setQuick(e.target.value)} spellCheck={false} placeholder={'# 폼 제목\n\n1. 질문 [객관식] *\n- 보기1\n- 보기2\n\n2. 다음 질문 [서술]\n조건: 1=보기1'} />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn primary" disabled={quick.trim().length < 3} onClick={createFromText}>이 내용으로 폼 만들기</button>
              <button className="btn" onClick={() => setQuick(EXAMPLE_TEXT)}>예시 넣어보기</button>
              <span className="mute">쓰는 법은 만든 뒤 편집 화면의 “쓰는 법”에서 볼 수 있어요</span>
            </div>
          </div>
        )}

        {storage === 'file' && (
          <div className="notice warn" style={{ marginBottom: 14 }}>
            지금은 <b>임시 파일 저장소</b>(./data/db.json)를 쓰고 있어요. 이 PC에서만 유지돼요. Vercel 등에 배포할 때는 Supabase 환경변수를 꼭 설정해야 저장돼요. (README 참고)
          </div>
        )}

        {forms === null ? (
          <div className="empty">불러오는 중…</div>
        ) : forms.length === 0 ? (
          <div className="card empty">
            <div style={{ fontSize: 44 }}>📝</div>
            <div style={{ fontWeight: 700, margin: '6px 0' }}>아직 만든 폼이 없어요</div>
            <div className="sub" style={{ marginBottom: 14 }}>“새 폼 만들기”를 누르고, 만들고 싶은 폼과 경우의 수를 말로 적어보세요.</div>
            <button className="btn primary" onClick={() => create(null, '새 폼')}>+ 새 폼 만들기</button>
          </div>
        ) : (
          <div className="formgrid">
            {forms.map((f) => (
              <div className="card formcard" key={f.id}>
                <div className="row nowrap">
                  <h3 className="grow">{f.data.title}</h3>
                  {f.data.closed ? <span className="badge err">마감</span> : <span className="badge ok">진행 중</span>}
                </div>
                <div className="stats">
                  <div className="stat"><b>{f.responseCount}</b><span>응답</span></div>
                  <div className="stat"><b>{f.data.questions.length}</b><span>문항</span></div>
                  <div className="stat"><b>{f.data.outcomes.length}</b><span>결과</span></div>
                </div>
                <div className="meta">v{f.version} · 수정 {fmt(f.updatedAt)} · /f/{f.slug}</div>
                <div className="row">
                  <a className="btn primary sm" href={`/admin/forms/${f.id}`}>편집</a>
                  <a className="btn sm" href={`/admin/forms/${f.id}?tab=dashboard`}>대시보드</a>
                  <a className="btn sm" href={`/f/${f.slug}`} target="_blank" rel="noreferrer">열기</a>
                  <button className="btn sm" onClick={() => create({ ...f.data, title: f.data.title + ' (복사)' })}>복제</button>
                  <button className="btn sm" onClick={() => downloadFile(`${f.slug}.txt`, formToText(f.data), 'text/plain')}>텍스트</button>
                  <ConfirmBtn askLabel={`정말? 응답 ${f.responseCount}건도 사라져요`} onConfirm={() => remove(f)}>삭제</ConfirmBtn>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {toastNode}
    </>
  );
}
