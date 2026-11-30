// 말로 설명하면 폼 JSON 으로 바꿔주는 부분. Gemini 또는 Anthropic 키 중 있는 것을 쓴다.
import { normalizeForm } from './schema.js';

const SYSTEM = `너는 "경우의 수가 많은 폼"을 설계하는 도구다. 사용자의 설명을 읽고 아래 JSON 스키마에 맞는 폼 하나를 만든다.
반드시 JSON 객체 하나만 출력한다. 설명, 마크다운, 코드펜스는 쓰지 않는다. 모든 문구는 한국어로 쓴다.

문항 유형 용어: 객관식=single(하나만 선택), 체크박스=multi(여러 개 선택), 드롭다운=select, 주관식(단답/짧은 글)=text, 주관식(서술/긴 글)=longtext, 숫자=number, 척도/점수=scale, 날짜=date.

스키마:
{
  "title": "폼 제목",
  "description": "폼 설명(선택)",
  "layout": "step" | "flow" | "page",   // step: 한 문항씩, flow: 답하면 다음 문항이 아래로 이어짐, page: 한 페이지에 전부. 분기가 있으면 step 또는 flow
  "submitLabel": "제출",
  "thanksMessage": "결과 조건에 안 걸릴 때 보여줄 마무리 문구",
  "questions": [
    {
      "id": "q1",                      // q1, q2, q3 ... 순서대로, 중복 금지
      "type": "single|multi|select|text|longtext|number|scale|date",
      "label": "질문 문구",
      "help": "보조 설명(선택)",
      "required": true,
      "options": [{"id":"o1","label":"선택지"}],   // single/multi/select 일 때만. id 는 문항 안에서 o1,o2,...
      "min": 1, "max": 5, "minLabel": "낮음", "maxLabel": "높음",  // scale 일 때만 (max-min <= 10)
      "showIf": { "match": "all|any", "rules": [ {"q":"q1","is":"eq","v":"o2"} ] }   // 선택. 없으면 항상 표시
    }
  ],
  "outcomes": [                        // 경우의 수별 결과 화면. 위에서부터 처음으로 조건이 맞는 것 하나만 보인다.
    {
      "id": "r1", "emoji": "🎓", "title": "결과 제목", "body": "결과 내용. {{q1}} 처럼 쓰면 그 문항의 답으로 바뀐다.",
      "linkUrl": "https://... (선택)", "linkLabel": "버튼 문구(선택)",
      "when": { "match": "all|any", "rules": [ {"q":"q1","is":"eq","v":"o1"} ] }   // 조건이 없는(when 생략) 결과는 항상 맞는 "기본 결과"이므로 반드시 맨 마지막에 둔다
    }
  ]
}

조건(rule)의 is 값과 v:
- single/select 문항: eq(v=선택지 id), neq, in(v=선택지 id 배열), nin, answered, empty
- multi 문항: has(v=선택지 id), nhas, in(v=id 배열, 하나라도 포함), hasAll(v=id 배열), answered, empty
- number/scale 문항: eq, gt, gte, lt, lte (v=숫자), answered, empty
- text/longtext/date 문항: answered, empty
answered/empty 에는 v 를 쓰지 않는다.

규칙:
- showIf 는 "자기보다 앞에 있는 문항"만 참조할 수 있다. 분기에 쓰이는 문항은 앞쪽에 둔다.
- 조건의 v 에는 반드시 선택지의 id(o1 등)를 쓴다. 라벨을 쓰지 않는다.
- 사용자가 말한 경우의 수(예: A이면서 B이면 → 결과X)는 빠짐없이 outcomes 로 만든다. 겹치는 경우에는 더 구체적인(조건이 많은) 결과를 위에 둔다.
- 사용자가 말하지 않은 문항·결과를 마음대로 늘리지 않는다. 다만 맨 마지막에 기본 결과 하나는 둔다.
- 기존 폼이 주어지면 사용자의 수정 요청만 반영하고, 나머지는 그대로 유지해서 전체 JSON 을 다시 출력한다.`;

function pickProvider() {
  const want = (process.env.AI_PROVIDER || '').toLowerCase();
  if (want === 'anthropic' && process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (want === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return null;
}

export const aiAvailable = () => !!pickProvider();

export function extractJson(text) {
  let t = String(text || '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('AI 응답에서 JSON 을 찾지 못했어요.');
  return JSON.parse(t.slice(a, b + 1));
}

async function callGemini(userText) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini 오류 (${res.status}): ${j?.error?.message || '알 수 없는 오류'}`);
  return j?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
}

async function callAnthropic(userText) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: 8000,
      system: SYSTEM,
      messages: [{ role: 'user', content: userText }],
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Anthropic 오류 (${res.status}): ${j?.error?.message || '알 수 없는 오류'}`);
  return (j.content || []).map((c) => c.text || '').join('');
}

// instruction: 사용자가 말로 적은 요청, current: 지금 편집 중인 폼(없으면 새로 만들기)
export async function generateForm(instruction, current) {
  const provider = pickProvider();
  if (!provider) throw new Error('AI 키가 없어요. 환경변수 GEMINI_API_KEY 또는 ANTHROPIC_API_KEY 를 설정해 주세요.');
  const user = current && current.questions?.length
    ? `[현재 폼 JSON]\n${JSON.stringify(current)}\n\n[수정 요청]\n${instruction}`
    : `[새 폼 요청]\n${instruction}`;
  const text = provider === 'gemini' ? await callGemini(user) : await callAnthropic(user);
  return normalizeForm(extractJson(text));
}
