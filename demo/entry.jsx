import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ConfirmBtn } from '../components/api.js';
import AdminHome from '../app/admin/page.js';
import Editor from '../components/Editor.js';
import { buildHtml } from '../lib/exportHtml.js';
import { installFetchShim, getDb, resetDb, addFake } from './mock.js';

installFetchShim();

const SHIM = '<script>window.fetch=function(u,o){return new Promise(function(res){var id=Math.random();function h(e){if(e.data&&e.data.ffId===id){removeEventListener("message",h);res(new Response(e.data.body,{status:e.data.status}));}}addEventListener("message",h);parent.postMessage({ffFetch:1,ffId:id,url:u,method:o&&o.method,body:o&&o.body},"*");});};</' + 'script>';

// 공개 폼 페이지(/f/주소)를 화면 위에 띄워서 보여준다. 응답은 가짜 백엔드로 들어간다.
function PublicOverlay({ slug, onClose }) {
  const rec = getDb().forms.find((f) => f.slug === slug);
  const html = rec ? buildHtml({ ...rec.data, version: rec.version }, { submitUrl: `/api/submit/${rec.id}` }).replace('<div id="app"></div>', '<div id="app"></div>' + SHIM) : '';
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(15,20,35,.6)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: '#fff', padding: '10px 16px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <b>공개 페이지 보기</b>
        <span className="mute">/f/{slug} · 여기서 낸 응답은 대시보드에 들어가요</span>
        <span className="spacer" />
        <button className="btn sm" onClick={onClose}>닫기 ✕</button>
      </div>
      {rec ? <iframe title="공개 페이지" srcDoc={html} style={{ flex: 1, border: 0, background: '#f4f5f8' }} /> : <div className="empty" style={{ background: '#fff', flex: 1 }}>없는 폼이에요</div>}
    </div>
  );
}

function TextModal({ file, onClose }) {
  const [msg, setMsg] = useState('');
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(15,20,35,.6)', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div className="card stack" style={{ width: 'min(760px, 100%)', maxHeight: '90vh' }}>
        <div className="h2" style={{ margin: 0 }}>{file.name}</div>
        <div className="notice info">체험판에서는 파일 다운로드가 막혀 있어요. 실제 사이트에서는 이 내용이 파일로 내려받아져요. 아래 내용을 복사해서 볼 수 있어요.</div>
        <textarea id="ff-modal-ta" className="txt code" readOnly style={{ minHeight: 260, maxHeight: '50vh' }} defaultValue={file.text} />
        <div className="row">
          <button className="btn primary" onClick={async () => {
            const ta = document.getElementById('ff-modal-ta'); ta.select();
            try { await navigator.clipboard.writeText(file.text); setMsg('복사했어요'); } catch { setMsg('위 내용을 직접 선택해서 복사해 주세요'); }
          }}>전체 복사</button>
          <button className="btn" onClick={onClose}>닫기</button>
          <span className="mute">{msg}</span>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [route, setRoute] = useState({ page: 'list' });
  const [overlay, setOverlay] = useState(null);
  const [file, setFile] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    window.__ffNav = (path) => {
      let m;
      if ((m = path.match(/^\/admin\/forms\/([^/?]+)(?:\?tab=(\w+))?/))) {
        window.__ffTab = m[2] || null;
        setRoute({ page: 'editor', id: m[1], tab: m[2] || 'text' });
        window.scrollTo(0, 0);
      } else if ((m = path.match(/^\/f\/([^/?]+)/))) setOverlay(m[1]);
      else { setRoute({ page: 'list' }); window.scrollTo(0, 0); }
    };
    window.__ffDownload = (name, text) => setFile({ name, text });
    window.__ffFake = (id) => addFake(id, 30);
    const onClick = (e) => {
      const a = e.target.closest && e.target.closest('a');
      const h = a && a.getAttribute('href');
      if (h && (h.startsWith('/admin') || h.startsWith('/f/'))) { e.preventDefault(); window.__ffNav(h); }
    };
    // 공개 페이지 iframe 이 보낸 fetch 요청을 가짜 백엔드로 넘겨준다
    const onMsg = async (e) => {
      const d = e.data;
      if (!d || !d.ffFetch) return;
      const r = await window.fetch(d.url, { method: d.method, body: d.body });
      e.source.postMessage({ ffId: d.ffId, body: await r.text(), status: r.status }, '*');
    };
    document.addEventListener('click', onClick);
    window.addEventListener('message', onMsg);
    return () => { document.removeEventListener('click', onClick); window.removeEventListener('message', onMsg); };
  }, []);

  return (
    <>
      <div className="demo-banner">
        <b>체험판</b> · 실제 사이트와 같은 화면이에요. 데이터는 이 브라우저에만 저장되고, 예시 폼과 예시 응답이 들어 있어요. “텍스트로 만들기” 탭에서 글을 고쳐 보세요. (공개 주소·파일 다운로드·AI 만들기는 실제 사이트에서 동작)
        <ConfirmBtn className="btn sm" askClassName="btn sm danger" askLabel="정말? 모두 사라져요" onConfirm={() => { resetDb(); setRoute({ page: 'list' }); setTick(tick + 1); }}>예시로 초기화</ConfirmBtn>
      </div>
      {route.page === 'list' ? <AdminHome key={tick} /> : <Editor key={route.id + ':' + route.tab + ':' + tick} id={route.id} />}
      {overlay && <PublicOverlay slug={overlay} onClose={() => setOverlay(null)} />}
      {file && <TextModal file={file} onClose={() => setFile(null)} />}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
