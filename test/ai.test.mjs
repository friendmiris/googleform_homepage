import assert from 'node:assert/strict';
process.env.GEMINI_API_KEY = 'k';
const { generateForm, extractJson } = await import('../lib/ai.js');
// 코드펜스·앞뒤 설명이 붙어도 JSON 추출
assert.equal(extractJson('설명입니다\n```json\n{"a":1}\n```').a, 1);
let seen;
globalThis.fetch = async (url, opt) => { seen = { url, body: JSON.parse(opt.body), headers: opt.headers };
  const form = { title: 'AI 폼', questions: [
    { id: 'q1', type: 'single', label: '직업?', options: [{id:'o1',label:'학생'},{id:'o2',label:'직장인'}] },
    { id: 'q2', type: 'text', label: '이름', showIf: { match: 'all', rules: [{ q: 'q1', is: 'eq', v: '학생' }] } } ],
    outcomes: [{ title: '학생 결과', when: { rules: [{ q: 'q1', is: 'eq', v: 'o1' }] } }, { title: '기본' }] };
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(form) }] } }] }) }; };
const f = await generateForm('학생이면 이름을 물어봐', null);
assert.match(seen.url, /gemini-2\.5-flash:generateContent/);
assert.equal(seen.headers['x-goog-api-key'], 'k');
assert.equal(f.questions[1].showIf.rules[0].v, 'o1', '라벨로 적힌 값이 id 로 보정됨');
assert.equal(f.outcomes[0].id, 'r1');
assert.equal(f.outcomes[1].when, null);
const f2 = await generateForm('수정', f);
assert.match(seen.body.contents[0].parts[0].text, /\[현재 폼 JSON\]/);
console.log('AI OK');
