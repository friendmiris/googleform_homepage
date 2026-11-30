import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { buildHtml } from '../lib/exportHtml.js';
import { parseText, EXAMPLE_TEXT } from '../lib/textform.js';
const form = parseText(EXAMPLE_TEXT).form; // 방식: 이어서
assert.equal(form.layout, 'flow');
const dom = new JSDOM(buildHtml(form, { submitUrl: '/api/submit/x' }), { runScripts: 'dangerously', pretendToBeVisual: true });
const w = dom.window, d = w.document; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
const posts = []; w.fetch = (u, o) => { posts.push(JSON.parse(o.body)); return Promise.resolve({ ok: true, json: async () => ({}) }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shown = () => [...d.querySelectorAll('.q')].filter((q) => !q.hidden).map((q) => q.getAttribute('data-q'));
const choose = (q, nth) => { const i = d.querySelectorAll(`.q[data-q="${q}"] input`)[nth]; i.checked = true; i.dispatchEvent(new w.Event('change', { bubbles: true })); };
const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));

assert.deepEqual(shown(), ['q1'], '처음엔 첫 문항만');
assert.equal(d.querySelector('.nav').hidden, true, '끝나기 전엔 제출 버튼 숨김');
choose('q1', 0); // 학생 → 클릭하면 바로 다음 경우(q2)가 아래에
assert.deepEqual(shown(), ['q1', 'q2'], '답하면 아래에 다음 문항이 이어서 뜸');
choose('q2', 1);
assert.deepEqual(shown(), ['q1', 'q2', 'q3']);
// 체크박스는 "다음"을 눌러야 이어짐
choose('q3', 0);
assert.deepEqual(shown(), ['q1', 'q2', 'q3'], '체크박스는 아직');
click(d.querySelector('.q[data-q="q3"] .flowbtn'));
assert.deepEqual(shown(), ['q1', 'q2', 'q3', 'q4']);
// 필수 드롭다운: 값 선택 전 건너뛰기 버튼 없음
assert.equal(d.querySelector('.q[data-q="q4"] .flowbtn').hidden, true);
const sel = d.querySelector('.q[data-q="q4"] select'); sel.value = sel.options[1].value; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
assert.deepEqual(shown(), ['q1', 'q2', 'q3', 'q4', 'q5']);
click(d.querySelector('.q[data-q="q5"] .sc[data-v="5"]'));
assert.deepEqual(shown(), ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'], '의지 4이상 → 이름 문항이 뜸');
// 필수 주관식: 비어 있으면 다음 비활성
assert.equal(d.querySelector('.q[data-q="q6"] .flowbtn').disabled, true);
const nm = d.querySelector('.q[data-q="q6"] input'); nm.value = '가나'; nm.dispatchEvent(new w.Event('input', { bubbles: true }));
assert.equal(d.querySelector('.q[data-q="q6"] .flowbtn').disabled, false);
click(d.querySelector('.q[data-q="q6"] .flowbtn'));
assert.deepEqual(shown(), ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7']);
// 선택 서술: 비워두고 건너뛰기 → 모두 끝 → 제출 버튼 등장
assert.equal(d.querySelector('.q[data-q="q7"] .flowbtn').textContent, '건너뛰기');
click(d.querySelector('.q[data-q="q7"] .flowbtn'));
assert.equal(d.querySelector('.nav').hidden, false, '마지막까지 끝나면 제출 버튼');
click(d.querySelector('.nav .btn.primary')); await sleep(50);
assert.equal(posts.length, 1); assert.equal(posts[0].outcome, form.outcomes[0].id);
assert.match(d.querySelector('.rbody').textContent, /가나님은 3~4학년 학생/);
// 앞 답을 바꾸면: 학생 → 직장인으로 바꾸면 q2 사라지고 번호 다시 매김
click(d.querySelector('.result .btn.ghost')); // 처음부터
choose('q1', 1);
assert.deepEqual(shown(), ['q1', 'q3'], '직장인이면 학년 문항은 건너뜀');
assert.equal(d.querySelector('.q[data-q="q3"] .qnum').textContent, '2.');
console.log('FLOW OK');
