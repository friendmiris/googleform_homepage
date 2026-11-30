import { build } from 'esbuild';
import fs from 'node:fs';
import { LOGIC_SRC } from '../lib/runtimeSource.js';

const out = await build({
  entryPoints: ['demo/entry.jsx'],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2020',
  loader: { '.js': 'jsx' }, jsx: 'automatic',
  alias: { '@': '.' },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync('app/globals.css', 'utf8');
const extra = `
body{font-family:'Noto Sans KR',Pretendard,'Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif}
.demo-banner{background:#16181d;color:#fff;font-size:13px;padding:8px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;position:relative;z-index:30}
.demo-banner b{background:#ffd43b;color:#16181d;border-radius:6px;padding:1px 8px}
.demo-banner .btn{margin-left:auto;background:#2a2e38;color:#fff;border-color:#3b4150}
.topbar{top:0}
`;
const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>경우의수 폼 — 체험판</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800&display=swap">
<style>${css}${extra}</style>
</head>
<body>
<div id="root"></div>
<script>${LOGIC_SRC}</script>
<script>${js}</script>
</body>
</html>`;
fs.mkdirSync('demo/dist', { recursive: true });
fs.writeFileSync('demo/dist/index.html', html);
console.log('demo/dist/index.html', (html.length / 1024).toFixed(0) + 'KB');
