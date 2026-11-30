'use client';
import { useState } from 'react';

export default function Login() {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) window.location.href = '/admin';
    else setErr(j.error || '로그인하지 못했어요.');
  }

  return (
    <form className="card login stack" onSubmit={submit}>
      <div className="brand" style={{ fontSize: 24 }}>
        경우의수 <b>폼</b>
      </div>
      <div className="sub">관리자 비밀번호를 입력해 주세요.</div>
      <input className="inp" type="password" autoFocus placeholder="비밀번호" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <div className="notice err">{err}</div>}
      <button className="btn primary" disabled={busy || !pw} style={{ justifyContent: 'center' }}>
        {busy ? '확인 중…' : '들어가기'}
      </button>
    </form>
  );
}
