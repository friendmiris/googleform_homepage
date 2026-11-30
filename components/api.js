'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

// 페이지 이동. 체험판(아티팩트)에서는 window.__ffNav 로 가로채서 화면만 바꾼다.
export function nav(path) {
  if (typeof window === 'undefined') return;
  if (window.__ffNav) window.__ffNav(path);
  else window.location.href = path;
}
export function getTabParam() {
  if (typeof window === 'undefined') return null;
  if (window.__ffTab !== undefined) return window.__ffTab;
  return new URLSearchParams(window.location.search).get('tab');
}

// 관리자 API 호출. 로그인이 풀렸으면 로그인 화면으로 보낸다.
export async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body !== undefined && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/api/auth')) {
    nav('/admin/login');
    throw new Error('로그인이 필요해요.');
  }
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data;
}

export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const show = useCallback((msg, kind = 'ok') => {
    setToast({ msg, kind });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const node = toast ? <div className={'toast' + (toast.kind === 'err' ? ' err' : '')}>{toast.msg}</div> : null;
  return [show, node];
}

export function downloadFile(name, text, type = 'text/plain') {
  if (typeof window !== 'undefined' && window.__ffDownload) return window.__ffDownload(name, text, type);
  const blob = new Blob([text], { type: type + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function TopBar({ children }) {
  return (
    <div className="topbar">
      <div className="topbar-in">
        <a className="brand" href="/admin">
          경우의수 <b>폼</b>
        </a>
        <div className="spacer" />
        {children}
        <button
          className="btn sm"
          onClick={async () => {
            await fetch('/api/auth', { method: 'DELETE' });
            nav('/admin/login');
          }}
        >
          로그아웃
        </button>
      </div>
    </div>
  );
}

// 확인창 대신: 한 번 누르면 "정말?" 로 바뀌고, 3초 안에 한 번 더 누르면 실행. (브라우저 확인창은 막히는 환경이 있어서 쓰지 않아요)
export function ConfirmBtn({ onConfirm, children, askLabel = '정말?', className = 'btn sm danger', title, askClassName }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      className={armed ? (askClassName || className) + ' armed' : className}
      title={armed ? '한 번 더 누르면 삭제돼요' : title}
      onBlur={() => setArmed(false)}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}
    >
      {armed ? askLabel : children}
    </button>
  );
}
