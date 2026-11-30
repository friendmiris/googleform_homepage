import { JSDOM } from 'jsdom';
import { buildHtml } from '../lib/exportHtml.js';
import { sample } from './sample.mjs';
import assert from 'node:assert/strict';

console.log('normalized rule v for q5:', JSON.stringify(sample.questions[4].showIf.rules));
assert.equal(sample.questions[4].showIf.rules[1].v, 'worker', 'label→id 변환');
assert.deepEqual(sample.questions[1].options.map(o=>o.id), ['o1','o2']);

function run(cfg){
  const html = buildHtml({ ...sample, version: 3 }, cfg);
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window;
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
  const posts = [];
  w.fetch = (url, opt) => { posts.push({ url, body: JSON.parse(opt.body) }); return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) }); };
  return { w, d: w.document, posts };
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const visibleLabels = (d) => [...d.querySelectorAll('.q')].filter(q => !q.hidden).map(q => q.querySelector('.qlabel').textContent.replace(/\*$/,''));
const click = (el) => el.dispatchEvent(new el.ownerDocument.defaultView.MouseEvent('click', { bubbles: true }));
const choose = (d, q, value) => { const i = d.querySelector('.q[data-q="'+q+'"] input[value="'+value+'"]'); i.checked = true; i.dispatchEvent(new d.defaultView.Event('change', { bubbles: true })); };

// 시나리오 1: 학생 → q2 노출 → 척도 5 → 이름 → 결과 a
{
  const { d, posts } = run({ submitUrl: 'https://x.test/api/submit/abc' });
  assert.deepEqual(visibleLabels(d), ['지금 하고 있는 일은?']);
  // 필수 미응답 시 다음 불가
  click(d.querySelector('.btn.primary'));
  assert.match(d.querySelector('.q[data-q="q1"] .qerr').textContent, /꼭 답/);
  choose(d, 'q1', 'student');
  await sleep(300); // 자동 진행
  assert.deepEqual(visibleLabels(d), ['어느 학년인가요?']);
  choose(d, 'q2', 'o2'); await sleep(300);
  assert.deepEqual(visibleLabels(d), ['관심 분야 (복수)']);
  choose(d, 'q3', 'o1'); choose(d, 'q3', 'o3');
  click(d.querySelector('.btn.primary')); // 다음
  assert.deepEqual(visibleLabels(d), ['참여 의지는?']);
  click(d.querySelector('.sc[data-v="5"]')); await sleep(300);
  assert.deepEqual(visibleLabels(d), ['이름을 알려주세요']);
  assert.equal(d.querySelector('.btn.primary').textContent, '제출');
  const inp = d.querySelector('.q[data-q="q5"] input'); inp.value = '밀밀'; inp.dispatchEvent(new d.defaultView.Event('input', { bubbles: true }));
  click(d.querySelector('.btn.primary')); await sleep(100);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].url, 'https://x.test/api/submit/abc');
  assert.equal(posts[0].body.outcome, 'a');
  assert.deepEqual(posts[0].body.answers.q3, ['o1','o3']);
  assert.equal(posts[0].body.readable.q2, '3~4학년');
  assert.equal(posts[0].body.formVersion, 3);
  assert.match(d.querySelector('.rtitle').textContent, /캠퍼스 반/);
  assert.match(d.querySelector('.rbody').textContent, /밀밀님, 3~4학년 학생/);
  console.log('시나리오1 OK (학생 경로)', JSON.stringify(posts[0].body));
}
// 시나리오 2: 직장인 → q2 건너뜀, 척도 낮아도 q5 노출(any), 결과 b, 학년 답은 버려짐
{
  const { d, posts } = run({ submitUrl: '/api/submit/abc' });
  choose(d, 'q1', 'student'); await sleep(300); choose(d, 'q2', 'o1'); await sleep(300); // 학생으로 답했다가
  // 뒤로가기 두 번 → q1 으로 돌아가 직장인으로 변경
  click(d.querySelector('.btn.ghost')); // q3 → q2
  click(d.querySelector('.btn.ghost')); // q2 → q1
  assert.deepEqual(visibleLabels(d), ['지금 하고 있는 일은?']);
  choose(d, 'q1', 'worker'); await sleep(300);
  assert.deepEqual(visibleLabels(d), ['관심 분야 (복수)']);
  click(d.querySelector('.btn.primary'));
  click(d.querySelector('.sc[data-v="2"]')); await sleep(300);
  assert.deepEqual(visibleLabels(d), ['이름을 알려주세요']);
  const inp = d.querySelector('.q[data-q="q5"] input'); inp.value = '길동'; inp.dispatchEvent(new d.defaultView.Event('input', { bubbles: true }));
  click(d.querySelector('.btn.primary')); await sleep(100);
  assert.equal(posts[0].body.outcome, 'b');
  assert.equal(posts[0].body.answers.q2, undefined, '숨겨진 문항 답은 저장 안 됨');
  console.log('시나리오2 OK (직장인 경로, 숨김 문항 제거)', JSON.stringify(posts[0].body.answers));
}
// 시나리오 3: 취업준비 + 낮은 의지 → q5 숨김 → 기본 결과 c
{
  const { d, posts } = run({ submitUrl: '/api/submit/abc' });
  choose(d, 'q1', 'job'); await sleep(300);
  click(d.querySelector('.btn.primary'));
  click(d.querySelector('.sc[data-v="1"]')); await sleep(300);
  assert.equal(d.querySelector('.btn.primary').textContent, '제출');
  click(d.querySelector('.btn.primary')); await sleep(100);
  assert.equal(posts[0].body.outcome, 'c');
  console.log('시나리오3 OK (기본 결과)');
}
// 시나리오 4: page 레이아웃 & 미리보기(저장 안 함)
{
  const html = buildHtml({ ...sample, layout: 'page' }, { preview: true });
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true });
  const d = dom.window.document; dom.window.scrollTo = () => {};
  assert.ok(d.querySelector('.banner'));
  assert.deepEqual(visibleLabels(d), ['1.지금 하고 있는 일은?','2.관심 분야 (복수)','3.참여 의지는?']);
  choose(d, 'q1', 'student');
  assert.deepEqual(visibleLabels(d), ['1.지금 하고 있는 일은?','2.어느 학년인가요?','3.관심 분야 (복수)','4.참여 의지는?']); // 번호는 보이는 순서로 다시 매겨짐
  console.log('시나리오4 OK (page 레이아웃)');
}
// 점검표 열거
{
  const { Q } = {};
  const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' });
  const { LOGIC_SRC } = await import('../lib/runtimeSource.js');
  const FF = new Function(LOGIC_SRC + ';return FF;')();
  const r = FF.enumerate(sample, 2000);
  const byOutcome = {}; r.rows.forEach(x => byOutcome[x.outcome] = (byOutcome[x.outcome]||0)+1);
  console.log('열거 행수', r.rows.length, byOutcome, 'truncated', r.truncated);
  assert.ok(byOutcome.a && byOutcome.b && byOutcome.c);
}
console.log('ALL PASS');
