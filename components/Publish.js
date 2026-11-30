'use client';
import { useEffect, useState } from 'react';
import { buildHtml } from '@/lib/exportHtml';
import { cleanSlug } from '@/lib/schema';
import { formToText } from '@/lib/textform';
import { downloadFile, copyText } from './api';

export default function Publish({ rec, form, slug, setSlug, dirty, toast }) {
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const publicUrl = `${origin}/f/${slug}`;
  const snapshot = { ...form, version: rec.version };

  async function copy(text) {
    toast((await copyText(text)) ? '복사했어요' : '복사하지 못했어요', 'ok');
  }

  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      {dirty && <div className="notice warn">저장하지 않은 변경이 있어요. 공개 주소에는 <b>저장한 내용</b>이 보이고, 내려받는 HTML에는 <b>지금 편집 중인 내용</b>이 들어가요.</div>}

      <div className="card stack">
        <div className="h2" style={{ margin: 0 }}>① 이 사이트에서 바로 공개</div>
        <div className="sub">저장하면 아래 주소로 누구나 열 수 있어요. 응답은 이 사이트에 모이고 대시보드에 바로 보여요.</div>
        <div className="row nowrap">
          <span className="mute" style={{ whiteSpace: 'nowrap' }}>{origin}/f/</span>
          <input className="inp" value={slug} onChange={(e) => setSlug(cleanSlug(e.target.value))} style={{ maxWidth: 240 }} />
          <button className="btn" onClick={() => copy(publicUrl)}>주소 복사</button>
          <a className="btn" href={publicUrl} target="_blank" rel="noreferrer">열기</a>
        </div>
        <div className="mute">주소(영문·숫자·-)를 바꾸면 저장해야 적용돼요. 이미 퍼뜨린 주소는 바꾸면 안 열리니 주의하세요.</div>
        <div>
          <span className="lab">다른 페이지에 넣기 (iframe)</span>
          <div className="code">{`<iframe src="${publicUrl}" style="width:100%;height:720px;border:0" loading="lazy"></iframe>`}</div>
        </div>
      </div>

      <div className="card stack">
        <div className="h2" style={{ margin: 0 }}>② HTML 파일 하나로 내려받아 따로 배포</div>
        <div className="sub">
          폼과 경우의 수 규칙이 <b>파일 하나</b>에 다 들어 있어요. GitHub → Vercel 등 어디든 올리면 그 주소가 곧 폼 페이지예요. 폼 내용을 고친 뒤에는 다시 내려받아 교체해야 해요.
        </div>
        <label className="field">
          <span className="lab">응답을 보낼 관리자 사이트 주소 (이 사이트를 배포한 주소)</span>
          <input className="inp" value={origin} onChange={(e) => setOrigin(e.target.value.replace(/\/$/, ''))} placeholder="https://내-관리자-사이트.vercel.app" />
        </label>
        <div className="row">
          <button
            className="btn primary"
            onClick={() => downloadFile(`${slug}.html`, buildHtml(snapshot, { submitUrl: `${origin}/api/submit/${rec.id}` }), 'text/html')}
          >
            ⬇ HTML 내려받기 (응답은 여기 대시보드로 모임)
          </button>
          <button className="btn" onClick={() => downloadFile(`${slug}-offline.html`, buildHtml(snapshot, {}), 'text/html')}>
            ⬇ 응답 저장 없는 HTML
          </button>
        </div>
        <div className="notice info">
          <b>배포 방법</b>: 내려받은 파일 이름을 <code>index.html</code>로 바꿔서 새 GitHub 저장소에 올리고 Vercel에서 Import하면 끝이에요. 이 사이트(관리자)는 <b>localhost:3000이 아닌 실제 주소로 배포</b>돼 있어야 응답이 모여요. 폼 안의 결과 규칙은 파일을 열어보면 보이니, 정답이 비밀인 퀴즈에는 쓰지 마세요.
        </div>
      </div>

      <div className="card stack">
        <div className="h2" style={{ margin: 0 }}>③ 백업</div>
        <div className="sub">폼 내용을 텍스트 파일로 보관해 두면, 목록 화면의 “텍스트로 바로 만들기”에 붙여넣어 언제든 되살릴 수 있어요. (응답 데이터는 포함되지 않아요. 대시보드에서 CSV로 받으세요.)</div>
        <div className="row">
          <button className="btn" onClick={() => downloadFile(`${slug}.txt`, formToText(form), 'text/plain')}>⬇ 폼 텍스트 내려받기</button>
          <button className="btn" onClick={async () => toast((await copyText(formToText(form))) ? '복사했어요' : '복사하지 못했어요', 'ok')}>텍스트 복사</button>
        </div>
      </div>
    </div>
  );
}
