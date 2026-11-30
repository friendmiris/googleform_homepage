import assert from 'node:assert/strict';
import { parseText, formToText, EXAMPLE_TEXT } from '../lib/textform.js';
import { lintForm } from '../lib/schema.js';
import { LOGIC_SRC } from '../lib/runtimeSource.js';
const FF = new Function(LOGIC_SRC + ';return FF;')();

// 1) 예시 텍스트가 오류 없이 폼이 된다
const r = parseText(EXAMPLE_TEXT);
console.log('errors', r.errors, 'warnings', r.warnings);
assert.equal(r.errors.length, 0);
const f = r.form;
assert.equal(f.title, '센터 설문조사'); assert.equal(f.layout, 'flow');
assert.deepEqual(f.questions.map(q => q.type), ['single','single','multi','select','scale','text','longtext']);
assert.equal(f.questions[0].required, true); assert.equal(f.questions[2].required, false);
assert.equal(f.questions[4].min, 1); assert.equal(f.questions[4].max, 5); assert.equal(f.questions[4].minLabel, '낮음'); assert.equal(f.questions[4].maxLabel, '높음');
// 조건: 5>=4 | 1=직장인  → any 2개
assert.equal(f.questions[5].showIf.match, 'any'); assert.equal(f.questions[5].showIf.rules.length, 2);
assert.deepEqual(f.questions[5].showIf.rules[0], { q: 'q5', is: 'gte', v: 4 });
const studentId = f.questions[0].options[0].id;
assert.deepEqual(f.questions[1].showIf.rules[0], { q: 'q1', is: 'eq', v: studentId });
// 결과 3개, 마지막이 기본
assert.equal(f.outcomes.length, 3); assert.equal(f.outcomes[2].when, null);
assert.equal(f.outcomes[0].emoji, '🎓'); assert.equal(f.outcomes[0].linkUrl, 'https://example.com'); assert.equal(f.outcomes[0].linkLabel, '신청서 보기');
assert.match(f.outcomes[0].body, /\{\{q6\}\}님은 \{\{q2\}\} 학생/);
assert.equal(lintForm(f).filter(x => x.level === 'error').length, 0);

// 2) 동작: 학생+의지5 → 캠퍼스 반 / 직장인 → 퇴근 후 / 그 외 기본
const run = (ans) => FF.pickOutcome(f, FF.visibleQuestions(f, ans).answers)?.title;
assert.equal(run({ q1: studentId, q2: f.questions[1].options[1].id, q5: 5 }), '캠퍼스 반');
assert.equal(run({ q1: f.questions[0].options[1].id, q5: 1 }), '퇴근 후 반');
assert.equal(run({ q1: f.questions[0].options[2].id, q5: 2 }), '가볍게 시작해 봐요');

// 3) 왕복: 폼→텍스트→폼 이 같은 폼(같은 id)
const t = formToText(f);
const r2 = parseText(t, f);
assert.equal(r2.errors.length, 0, JSON.stringify(r2.errors));
assert.deepEqual(r2.form, f, '왕복 후 동일');
console.log('--- 직렬화 결과 ---\n' + t);

// 4) 수정: 문항 끼워 넣기·보기 추가·문구 수정해도 기존 id 유지, 지운 것은 retired
const edited = t
  .replace('3. 관심 분야를 모두 골라 주세요', '3. 새로 끼운 문항 [주관식]\n\n4. 관심 분야를 모두 골라 주세요')
  .replace('- 운동', '- 운동\n- 문화 행사')
  .replace('- 광주 서구\n', '')   // 보기 삭제
  .replace('1. 지금 하고 있는 일은?', '1. 지금 하는 일은 무엇인가요?'); // 문구 변경(같은 자리·같은 유형 → 같은 문항)
// 번호가 밀리므로 조건/치환 번호도 같이 바꿔 준다 (사용자도 이렇게 고침)
const edited2 = edited.replaceAll('5>=4', '6>=4').replace('6. 이름을', '7. 이름을').replace('조건: 6>=4 | 1=직장인', '조건: 6>=4 | 1=직장인').replace('5. 참여 의지', '6. 참여 의지').replace('7. 바라는', '8. 바라는').replace('4. 사는 지역', '5. 사는 지역');
const r3 = parseText(edited2, f);
console.log('편집 후 errors', r3.errors, 'warn', r3.warnings.map(w=>w.msg));
const g = r3.form;
assert.equal(g.questions.length, 8);
assert.equal(g.questions[0].id, 'q1', '문구가 바뀐 1번도 id 유지');
assert.equal(g.questions[0].options[0].id, studentId);
const old3 = f.questions[2]; const new4 = g.questions.find(q => q.label.startsWith('관심'));
assert.equal(new4.id, old3.id, '밀린 문항도 라벨로 같은 id');
assert.equal(new4.options.length, 4); assert.equal(new4.options.slice(0, 3).map(o => o.id).join(), old3.options.map(o => o.id).join());
const inserted = g.questions.find(q => q.label.startsWith('새로'));
assert.ok(!f.questions.some(q => q.id === inserted.id), '새 문항은 새 id');
const region = g.questions.find(q => q.label.startsWith('사는'));
assert.equal(region.options.length, 2);
assert.ok(g.retired.includes(f.questions[3].options[2].id), '지운 보기는 retired');

// 5) 오류 메시지
const bad = parseText('# x\n1. 직업 [객관식]\n- 학생\n- 직장인\n2. 학년 [주관식]\n조건: 1=학샌\n3. 값 [숫자]\n조건: 1=학생 & 2 응답 | 2 응답\n결과:\n- A | 9=1\n');
console.log(bad.errors.map(e => `${e.line}: ${e.msg}`));
assert.equal(bad.errors.length, 3);
assert.match(bad.errors[0].msg, /“학샌” 보기가 없어요/);
// 6) 느슨한 표기
const loose = parseText(`# 설문
1. 만족도 (척도)
2. 성별 (객관식)
- 남
- 여
3) 나이 [숫자 0~120, 필수]
Q4. 연락처 [주관식] (선택)
조건: 3번 20 이상 그리고 2번은 여
`);
console.log(loose.errors, loose.warnings.map(w => w.msg));
assert.equal(loose.errors.length, 0);
assert.equal(loose.form.questions[0].type, 'scale');
assert.equal(loose.form.questions[2].min, 0); assert.equal(loose.form.questions[2].max, 120); assert.equal(loose.form.questions[2].required, true);
assert.equal(loose.form.questions[3].showIf.rules.length, 2);
assert.deepEqual(loose.form.questions[3].showIf.rules[0], { q: 'q3', is: 'gte', v: 20 });
console.log('TEXTFORM OK');
