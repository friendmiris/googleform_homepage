import { LOGIC_SRC, UI_SRC, CSS_SRC } from './runtimeSource.js';

const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);
const jsonForScript = (v) =>
  JSON.stringify(v)
    .replace(/</g, '\\u003c')
    .split(LS).join('\\u2028')
    .split(PS).join('\\u2029');

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 폼 하나를 파일 하나짜리 HTML로 만든다. (서버 /f/[slug] 와 "HTML 내려받기"가 같은 결과를 쓴다)
// cfg: { submitUrl?: string, preview?: boolean, retry?: boolean }
export function buildHtml(form, cfg = {}) {
  const title = esc(form.title || '폼');
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta property="og:title" content="${title}">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css">
<style>${CSS_SRC}</style>
</head>
<body>
<div id="app"></div>
<script>window.__FORM__=${jsonForScript(form)};window.__CFG__=${jsonForScript(cfg)};</script>
<script>${LOGIC_SRC}</script>
<script>${UI_SRC}</script>
</body>
</html>`;
}
