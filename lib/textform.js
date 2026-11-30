// 사람이 적는 텍스트 ⇄ 폼.  parseText(text, prevForm?) / formToText(form)
// prevForm 을 주면 같은 문항·선택지·결과는 기존 id 를 그대로 써서, 이미 모인 응답이 어긋나지 않게 한다.
import { normalizeForm, nextId, CHOICE_TYPES } from './schema.js';

export const EXAMPLE_TEXT = `# 센터 설문조사
설명: 3분이면 끝나요. 솔직하게 답해 주세요.
방식: 이어서

1. 지금 하고 있는 일은? [객관식] *
- 학생
- 직장인
- 취업 준비

2. 몇 학년인가요? [객관식] *
조건: 1=학생
- 1~2학년
- 3~4학년

3. 관심 분야를 모두 골라 주세요 [체크박스]
- 독서
- 봉사
- 운동

4. 사는 지역은? [드롭다운] *
- 광주 북구
- 광주 동구
- 광주 서구

5. 참여 의지는 어느 정도인가요? [척도 1~5 낮음~높음] *

6. 이름을 알려 주세요 [주관식] *
조건: 5>=4 | 1=직장인

7. 바라는 점이 있다면 적어 주세요 [서술]

결과:
- 🎓 캠퍼스 반 | 1=학생 & 5>=4
  {{6}}님은 {{2}} 학생이고 의욕도 높아서 캠퍼스 반이 잘 맞아요.
  링크: https://example.com 신청서 보기
- 💼 퇴근 후 반 | 1=직장인
  평일 저녁에 모이는 반이에요.
- 🌱 가볍게 시작해 봐요
  먼저 참관부터 해 보세요.
`;

export const CHEATSHEET = [
  ['제목·설정', '# 제목  /  설명: …  /  방식: 한 문항씩 · 이어서 · 한 페이지  /  색: #2f6bff  /  마무리: …  /  상태: 마감'],
  ['문항', '1. 질문 [유형] *      (* 또는 [필수] = 꼭 답해야 함,  번호는 순서대로 자동)'],
  ['유형', '객관식 · 체크박스 · 드롭다운 · 주관식 · 서술 · 숫자 · 척도 · 날짜    예) [척도 1~5 낮음~높음]  [숫자 0~120]'],
  ['선택지', '문항 아래에 한 줄씩  - 보기1'],
  ['보조', '설명: …   안내: …(입력칸 안내 문구)'],
  ['보이는 조건', '조건: 1=학생     조건: 5>=4 | 1=직장인     (& 그리고 · | 또는)'],
  ['조건 모양', '3번=독서/봉사(하나)  3 포함 독서  3 전부포함 독서/봉사  3 미포함 운동  1!=학생  5>=4  6 응답  6 무응답'],
  ['결과', '결과:  아래에  - 🎓 제목 | 조건  다음 줄부터 들여써서 내용,  링크: 주소 버튼글자.  조건 없는 결과는 맨 아래(기본).'],
  ['답변 넣기', '결과 내용에 {{6}} → 6번 문항의 답으로 바뀜'],
];

// ---------------------------------------------------------------------------------------------
const norm = (s) => String(s).replace(/\s+/g, '').toLowerCase();

const TYPE_ORDER = [
  ['longtext', ['서술', '장문', '긴글', '여러줄', '주관식서술']],
  ['scale', ['척도', '점수', '별점', '평점']],
  ['number', ['숫자', 'number']],
  ['date', ['날짜', '일자', 'date']],
  ['multi', ['체크박스', '복수', '다중', '중복선택', '체크']],
  ['select', ['드롭다운', '셀렉트', '선택목록', '풀다운', 'dropdown']],
  ['single', ['객관식', '단일', '라디오', '하나선택']],
  ['text', ['주관식', '단답', '짧은글', '한줄', '텍스트', '기타입력']],
];
const ALL_ALIASES = new Set(TYPE_ORDER.flatMap(([, a]) => a));

function detectType(token) {
  const t = norm(token);
  for (const [type, aliases] of TYPE_ORDER) if (aliases.some((a) => t.includes(a))) return type;
  return null;
}

const BULLET = /^\s*(?:[-–—•·ㆍ○●□☐▢◦▪▫*▶]\s+|[①-⑳]\s*|\(?[A-Za-z]\)\s+|[가-하][.)]\s+)(.+)$/;
const QHEAD = /^(?:[Qq]\s*)?(\d{1,3})\s*[.)．:：、]\s*(.+)$/;
const SECTION_RESULT = /^#{0,3}\s*(?:결과|결과\s*화면|경우의\s*수)\s*[:：]?\s*$/;
const KEY = (names) => new RegExp('^(?:[-•]\\s*)?(?:' + names + ')\\s*[:：]\\s*(.*)$');
const K_COND = KEY('조건|표시조건|만약|if');
const K_HELP = KEY('설명|도움말|도움|help');
const K_HOLD = KEY('안내|힌트|입력안내|placeholder');
const K_LINK = KEY('링크|버튼링크|link');
const K_BTN = KEY('버튼|버튼글자|버튼문구');

function parseHeader(rest) {
  let s = rest.trim();
  let required = false, optional = false, type = null, min, max, minLabel = '', maxLabel = '';

  if (/\*\s*$/.test(s)) { required = true; s = s.replace(/\s*\*+\s*$/, ''); }

  const takeToken = (tok) => {
    const t = tok.trim();
    if (!t) return true;
    if (/^필수(?:입니다|응답)?$/.test(t)) { required = true; return true; }
    if (/^선택(?:사항)?$/.test(t)) { optional = true; return true; }
    const ty = detectType(t);
    if (ty) {
      type = ty;
      const r = t.match(/(-?\d+)\s*[~\-–～]\s*(-?\d+)/);
      if (r) { min = Number(r[1]); max = Number(r[2]); }
      const pts = t.match(/(\d+)\s*점/);
      if (ty === 'scale' && !r && pts) { min = 1; max = Number(pts[1]); }
      const rest2 = t.replace(/(-?\d+)\s*[~\-–～]\s*(-?\d+)/, '').replace(/\d+\s*점/, '');
      const lab = rest2.match(/([^\s~～,]+)\s*[~～]\s*([^\s~～,]+)/);
      if (ty === 'scale' && lab) { minLabel = lab[1]; maxLabel = lab[2]; }
      return true;
    }
    if (type === 'scale') {
      const lab = t.match(/^([^~～]+)\s*[~～]\s*(.+)$/);
      if (lab) { minLabel = lab[1].trim(); maxLabel = lab[2].trim(); return true; }
    }
    return false;
  };

  // [ ... ] 안의 유형/필수 표시
  s = s.replace(/[\[［]([^\]］]*)[\]］]/g, (whole, inner) => {
    const toks = inner.split(/[,，·]/);
    const known = toks.some((t) => /^\s*(필수|선택)/.test(t) || detectType(t));
    if (!known) return whole;
    toks.forEach(takeToken);
    return '';
  });
  // 끝의 (객관식) (필수) 같은 괄호
  s = s.replace(/\s*[(（]\s*([^()（）]*)\s*[)）]\s*$/, (whole, inner) => {
    const t = inner.trim();
    if (/^(필수|선택)(사항)?$/.test(t) || ALL_ALIASES.has(norm(t))) { takeToken(t); return ''; }
    return whole;
  });
  if (/\*\s*$/.test(s)) { required = true; s = s.replace(/\s*\*+\s*$/, ''); }

  return { label: s.trim(), type, required: required && !optional, min, max, minLabel, maxLabel };
}

// ---- 조건 문장 ------------------------------------------------------------------------------
const AND_RE = /(?:&|＆|\s그리고\s|\s[Aa][Nn][Dd]\s)/;
const OR_RE = /(?:\||｜|\s또는\s|\s혹은\s|\s[Oo][Rr]\s)/;
const RULE_RE = /^(?:[Qq]|문항)?\s*(\d+)\s*(?:번(?:째)?)?\s*(?:(?:이|가|은|는)(?=\s))?\s*(전부\s*포함|미포함|포함하지\s*(?:않음|않는다|않)|포함|무응답|응답|>=|<=|≥|≤|!=|≠|=|>|<)?\s*(.*)$/;

function findOpt(q, s) {
  const k = norm(s);
  return q.options.find((o) => norm(o.label) === k);
}

// 한 줄 조건 → {match, rules:[{q, is, v}]} (q·선택지는 임시 id). 실패하면 error 문자열.
function parseCond(str, qs, selfIndex) {
  let text = str.trim();
  if (!text) return { error: '조건이 비어 있어요.' };
  const hasAnd = AND_RE.test(text), hasOr = OR_RE.test(text);
  if (hasAnd && hasOr) return { error: '한 줄에 "그리고(&)"와 "또는(|)"를 같이 쓸 수 없어요. 결과를 나눠서 적어 주세요.' };
  const parts = text.split(hasOr ? new RegExp('\\s*' + OR_RE.source + '\\s*') : new RegExp('\\s*' + AND_RE.source + '\\s*')).map((x) => x.trim()).filter(Boolean);
  const rules = [];
  for (const part of parts) {
    const m = part.match(RULE_RE);
    if (!m) return { error: `조건 "${part}" 을(를) 이해하지 못했어요. 예) 1=학생  5>=4  3 포함 독서` };
    const pos = Number(m[1]);
    const q = qs[pos - 1];
    if (!q) return { error: `조건 "${part}": ${pos}번 문항이 없어요.` };
    if (selfIndex !== null && pos - 1 >= selfIndex) return { error: `조건 "${part}": 자기보다 앞에 있는 문항만 조건으로 쓸 수 있어요. (${pos}번은 뒤에 있어요)` };
    let op = (m[2] || '').replace(/\s+/g, '');
    let val = (m[3] || '').trim();
    const suffix = val.match(/^(.*?)\s*(이상|이하|초과|미만)$/);
    if (suffix) { val = suffix[1].trim(); op = { 이상: '>=', 이하: '<=', 초과: '>', 미만: '<' }[suffix[2]]; }
    val = val.replace(/\s*(?:이면|일\s*때|인\s*경우|라면|이고|이다)$/, '').trim();
    if (!op) op = val ? '=' : '';
    if (/^포함하지/.test(op)) op = '미포함';
    if (op === '≥') op = '>=';
    if (op === '≤') op = '<=';
    if (op === '≠') op = '!=';
    if (!op) return { error: `조건 "${part}": 어떻게 비교할지 적어 주세요. 예) ${pos}=값  ${pos}>=4` };

    if (op === '응답' || op === '무응답') { rules.push({ q: q.tmp, is: op === '응답' ? 'answered' : 'empty', v: null }); continue; }
    if (!val) return { error: `조건 "${part}": 비교할 값이 없어요.` };

    if (CHOICE_TYPES.includes(q.type)) {
      let ids;
      const whole = findOpt(q, val);
      if (whole) ids = [whole.tmp];
      else {
        const labels = val.split(/\s*[\/,]\s*/).filter(Boolean);
        ids = [];
        for (const lab of labels) {
          const o = findOpt(q, lab);
          if (!o) return { error: `조건 "${part}": ${pos}번 문항(“${q.label}”)에 “${lab}” 보기가 없어요. 보기: ${q.options.map((x) => x.label).join(' / ') || '(없음)'}` };
          ids.push(o.tmp);
        }
      }
      const many = ids.length > 1;
      let is;
      if (op === '=') is = many ? 'in' : 'eq';
      else if (op === '!=') is = many ? 'nin' : 'neq';
      else if (op === '포함') is = q.type === 'multi' ? (many ? 'in' : 'has') : many ? 'in' : 'eq';
      else if (op === '미포함') is = many ? 'nin' : q.type === 'multi' ? 'nhas' : 'neq';
      else if (op === '전부포함') is = 'hasAll';
      else return { error: `조건 "${part}": 선택형 문항에는 ${op} 를 쓸 수 없어요.` };
      rules.push({ q: q.tmp, is, v: is === 'eq' || is === 'neq' || is === 'has' || is === 'nhas' ? ids[0] : ids });
    } else if (q.type === 'number' || q.type === 'scale') {
      const n = Number(val.replace(/[,점]/g, ''));
      if (!Number.isFinite(n)) return { error: `조건 "${part}": 숫자로 비교해야 해요.` };
      const is = { '=': 'eq', '>=': 'gte', '<=': 'lte', '>': 'gt', '<': 'lt' }[op];
      if (!is) return { error: `조건 "${part}": 숫자 문항에는 ${op} 를 쓸 수 없어요.` };
      rules.push({ q: q.tmp, is, v: n });
    } else {
      return { error: `조건 "${part}": 글·날짜 문항에는 "응답/무응답" 조건만 쓸 수 있어요. 예) ${pos} 응답` };
    }
  }
  return { cond: { match: hasOr ? 'any' : 'all', rules } };
}

// ---- 파서 -----------------------------------------------------------------------------------
export function parseText(text, prev = null) {
  const errors = [], warnings = [];
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const meta = { title: '', desc: [], layout: null, accent: null, submitLabel: null, thanks: null, closed: null };
  const qs = [], outs = [];
  let section = 'meta', curQ = null, curO = null, optCounter = 0;
  const err = (ln, msg) => errors.push({ line: ln, msg });
  const warn = (ln, msg) => warnings.push({ line: ln, msg });

  const layoutOf = (v) => {
    if (/이어|아래|스크롤|흐름|flow|쭉|계속/i.test(v)) return 'flow';
    if (/한\s*문항|하나씩|step|단계/i.test(v)) return 'step';
    if (/페이지|전부|한꺼번|한번에|page/i.test(v)) return 'page';
    return null;
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    const ln = i + 1;
    if (line.startsWith('//')) continue;
    if (!line) { if (curO) curO.body.push(''); continue; }

    if (SECTION_RESULT.test(line)) { section = 'results'; curQ = null; continue; }

    // ----- 결과 구역 -----
    if (section === 'results') {
      const m = raw.match(/^ {0,1}[-•·*]\s+(.+)$/);
      if (m) {
        const parts = m[1].split(/\s*[|｜]\s*/);
        let head = parts[0].trim();
        let emoji = '';
        const em = head.match(/^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*/u);
        if (em) { emoji = em[1]; head = head.slice(em[0].length); }
        curO = { line: ln, emoji, title: head.trim(), body: [], condStr: parts.slice(1).join(' | ').trim() || null, condLine: ln, linkUrl: '', linkLabel: '' };
        outs.push(curO);
        continue;
      }
      if (!curO) { warn(ln, `결과는 "- 제목 | 조건" 모양으로 시작해 주세요: ${line.slice(0, 30)}`); continue; }
      let k;
      if ((k = line.match(K_COND))) { curO.condStr = k[1].trim(); curO.condLine = ln; continue; }
      if ((k = line.match(K_LINK))) {
        const mm = k[1].trim().match(/^(https?:\/\/\S+)\s*(.*)$/i);
        if (mm) { curO.linkUrl = mm[1]; if (mm[2]) curO.linkLabel = mm[2]; } else warn(ln, '링크는 http(s):// 로 시작해야 해요.');
        continue;
      }
      if ((k = line.match(K_BTN))) { curO.linkLabel = k[1].trim(); continue; }
      curO.body.push(raw.replace(/^(?: {1,4}|\t)/, '').replace(/\s+$/, ''));
      continue;
    }

    // ----- 문항 머리글 -----
    let hm = line.match(QHEAD);
    let headRest = hm ? hm[2] : null;
    if (headRest !== null) {
      const h = parseHeader(headRest);
      curQ = { line: ln, num: hm ? Number(hm[1]) : null, tmp: 'q' + (qs.length + 1), label: h.label, type: h.type, required: h.required, min: h.min, max: h.max, minLabel: h.minLabel, maxLabel: h.maxLabel, help: '', placeholder: '', options: [], condStr: null, condLine: ln };
      if (!curQ.label) warn(ln, '질문 문구가 비어 있어요.');
      if (curQ.num !== null && curQ.num !== qs.length + 1) warn(ln, `번호 ${curQ.num}번은 순서에 맞춰 ${qs.length + 1}번으로 매겨져요. 조건의 번호도 순서 기준이에요.`);
      qs.push(curQ);
      continue;
    }

    // ----- 첫 문항 앞: 제목/설정 -----
    if (!curQ) {
      let k;
      if ((k = line.match(/^#\s+(.+)$/))) { meta.title = k[1].trim(); continue; }
      if ((k = line.match(KEY('제목')))) { meta.title = k[1].trim(); continue; }
      if ((k = line.match(KEY('설명|소개')))) { meta.desc.push(k[1].trim()); continue; }
      if ((k = line.match(KEY('방식|화면|레이아웃|보기')))) {
        const l = layoutOf(k[1]);
        if (l) meta.layout = l; else warn(ln, '방식은 "한 문항씩", "이어서", "한 페이지" 중에서 적어 주세요.');
        continue;
      }
      if ((k = line.match(KEY('색|색상|대표색')))) {
        const c = k[1].trim().match(/#[0-9a-fA-F]{6}/);
        if (c) meta.accent = c[0]; else warn(ln, '색은 #2f6bff 처럼 적어 주세요.');
        continue;
      }
      if ((k = line.match(KEY('제출|제출버튼|제출버튼문구')))) { meta.submitLabel = k[1].trim(); continue; }
      if ((k = line.match(KEY('마무리|완료|감사|완료문구')))) { meta.thanks = k[1].trim(); continue; }
      if ((k = line.match(KEY('상태')))) { meta.closed = /마감|닫/.test(k[1]); continue; }
      meta.desc.push(line); // 제목 아래 그냥 적은 줄은 설명으로
      continue;
    }

    // ----- 문항 속성/선택지 -----
    let k;
    if ((k = line.match(K_COND))) { curQ.condStr = k[1].trim(); curQ.condLine = ln; continue; }
    if ((k = line.match(K_HOLD))) { curQ.placeholder = k[1].trim(); continue; }
    if ((k = line.match(K_HELP))) { curQ.help = k[1].trim(); continue; }
    if (/^필수$/.test(line)) { curQ.required = true; continue; }
    if (/^선택$/.test(line)) { curQ.required = false; continue; }
    const bm = raw.match(BULLET);
    if (bm) { curQ.options.push({ tmp: 'o' + ++optCounter, label: bm[1].trim() }); continue; }
    if (!curQ.help && !curQ.options.length) { curQ.help = line; continue; }
    warn(ln, `이해하지 못한 줄이라 건너뛰었어요: ${line.slice(0, 40)}`);
  }

  // ----- 문항 유형 확정 -----
  for (const q of qs) {
    if (!q.type) q.type = q.options.length ? 'single' : 'text';
    if (CHOICE_TYPES.includes(q.type) && q.options.length < 2) warn(q.line, `"${q.label}" 문항의 보기가 ${q.options.length}개예요. 보기는 "- 보기" 줄로 2개 이상 적어 주세요.`);
    if (!CHOICE_TYPES.includes(q.type) && q.options.length) warn(q.line, `"${q.label}" 문항은 ${q.type === 'text' ? '주관식' : '이 유형'}이라 보기를 쓰지 않아요. 보기를 쓰려면 [객관식]/[체크박스]/[드롭다운]으로 적어 주세요.`);
  }

  // ----- 조건 해석 (모든 문항을 읽은 뒤) -----
  qs.forEach((q, idx) => {
    if (!q.condStr) return;
    const r = parseCond(q.condStr, qs, idx);
    if (r.error) err(q.condLine, `${idx + 1}번 문항: ${r.error}`);
    else q.showIf = r.cond;
  });
  outs.forEach((o, idx) => {
    if (!o.condStr) return;
    const r = parseCond(o.condStr, qs, null);
    if (r.error) err(o.condLine, `결과 ${idx + 1}(${o.title || '제목 없음'}): ${r.error}`);
    else o.when = r.cond;
  });
  const defIdx = outs.findIndex((o) => !o.condStr);
  if (defIdx >= 0 && defIdx < outs.length - 1) warn(outs[defIdx].line, `"${outs[defIdx].title}" 결과는 조건이 없어서 항상 맞아요. 아래 결과들은 보이지 않으니 맨 아래로 옮겨 주세요.`);

  // ----- id 부여 (기존 폼이 있으면 같은 것은 같은 id 유지) -----
  const used = new Set(prev?.retired || []);
  const retired = new Set(prev?.retired || []);
  const prevQs = prev?.questions || [];
  prevQs.forEach((q) => { used.add(q.id); (q.options || []).forEach((o) => used.add(o.id)); });
  (prev?.outcomes || []).forEach((o) => used.add(o.id));

  const qMatch = new Map(); // draft q → prev q
  const takenQ = new Set();
  const nz = (s) => norm(s || '');
  qs.forEach((q) => {
    const p = prevQs.find((x) => !takenQ.has(x.id) && nz(x.label) === nz(q.label));
    if (p) { qMatch.set(q, p); takenQ.add(p.id); }
  });
  qs.forEach((q, i) => {
    if (qMatch.has(q)) return;
    const p = prevQs[i];
    if (p && !takenQ.has(p.id) && p.type === q.type) { qMatch.set(q, p); takenQ.add(p.id); }
  });
  const qIdMap = {}, oIdMap = {};
  const alloc = (prefix) => { const id = nextId(prefix, used); used.add(id); return id; };
  qs.forEach((q) => {
    const p = qMatch.get(q);
    q.id = p ? p.id : alloc('q');
    qIdMap[q.tmp] = q.id;
    const takenO = new Set();
    const pOpts = p?.options || [];
    q.options.forEach((o) => {
      const po = pOpts.find((x) => !takenO.has(x.id) && nz(x.label) === nz(o.label));
      if (po) { o.id = po.id; takenO.add(po.id); }
    });
    q.options.forEach((o, oi) => {
      if (o.id) return;
      const po = pOpts[oi];
      if (po && !takenO.has(po.id)) { o.id = po.id; takenO.add(po.id); } else o.id = alloc('o');
    });
    q.options.forEach((o) => (oIdMap[o.tmp] = o.id));
    pOpts.forEach((po) => { if (!takenO.has(po.id)) retired.add(po.id); });
  });
  prevQs.forEach((p) => { if (!takenQ.has(p.id)) { retired.add(p.id); (p.options || []).forEach((o) => retired.add(o.id)); } });

  const prevOuts = prev?.outcomes || [];
  const takenR = new Set();
  const oMatch = new Map();
  outs.forEach((o) => {
    const p = prevOuts.find((x) => !takenR.has(x.id) && nz(x.title) === nz(o.title));
    if (p) { oMatch.set(o, p); takenR.add(p.id); }
  });
  outs.forEach((o, i) => {
    if (oMatch.has(o)) return;
    const p = prevOuts[i];
    if (p && !takenR.has(p.id)) { oMatch.set(o, p); takenR.add(p.id); }
  });
  outs.forEach((o) => { o.id = oMatch.get(o)?.id || alloc('r'); });
  prevOuts.forEach((p) => { if (!takenR.has(p.id)) retired.add(p.id); });
  // 되살아난 id 는 retired 에서 뺀다
  qs.forEach((q) => { retired.delete(q.id); q.options.forEach((o) => retired.delete(o.id)); });
  outs.forEach((o) => retired.delete(o.id));

  const mapCond = (c) => c && {
    match: c.match,
    rules: c.rules.map((r) => ({ q: qIdMap[r.q], is: r.is, v: Array.isArray(r.v) ? r.v.map((x) => oIdMap[x] || x) : typeof r.v === 'string' ? oIdMap[r.v] || r.v : r.v })),
  };
  const place = (s, ln) => String(s || '').replace(/\{\{\s*(\d+)\s*\}\}/g, (w, n) => {
    const q = qs[Number(n) - 1];
    if (!q) { warn(ln, `{{${n}}} 은(는) 없는 문항 번호예요.`); return w; }
    return '{{' + q.id + '}}';
  });

  const raw = {
    title: meta.title || prev?.title || '새 폼',
    description: meta.desc.join('\n').trim(),
    layout: meta.layout || prev?.layout || 'step',
    accent: meta.accent || prev?.accent,
    submitLabel: meta.submitLabel || prev?.submitLabel,
    thanksMessage: meta.thanks ?? prev?.thanksMessage,
    closed: meta.closed ?? prev?.closed ?? false,
    retired: [...retired],
    questions: qs.map((q) => ({
      id: q.id, type: q.type, label: q.label, help: q.help, required: q.required, placeholder: q.placeholder,
      options: q.options.map((o) => ({ id: o.id, label: o.label })),
      min: q.min, max: q.max, minLabel: q.minLabel, maxLabel: q.maxLabel,
      showIf: mapCond(q.showIf),
    })),
    outcomes: outs.map((o) => ({
      id: o.id, emoji: o.emoji, title: place(o.title, o.line), body: place(o.body.join('\n').replace(/^\n+|\n+$/g, ''), o.line),
      linkUrl: o.linkUrl, linkLabel: o.linkLabel, when: mapCond(o.when),
    })),
  };
  if (!qs.length) warn(1, '아직 문항이 없어요. "1. 질문 [객관식]" 처럼 적어 보세요.');
  return { form: normalizeForm(raw), errors, warnings };
}

// ---- 폼 → 텍스트 ------------------------------------------------------------------------------
const TYPE_TEXT = { single: '객관식', multi: '체크박스', select: '드롭다운', text: '주관식', longtext: '서술', number: '숫자', scale: '척도', date: '날짜' };
const LAYOUT_TEXT = { step: '한 문항씩', flow: '이어서', page: '한 페이지' };

function condText(form, cond) {
  if (!cond || !cond.rules?.length) return '';
  const parts = [];
  for (const r of cond.rules) {
    const pos = form.questions.findIndex((q) => q.id === r.q) + 1;
    if (!pos) continue;
    const q = form.questions[pos - 1];
    const lab = (id) => q.options?.find((o) => o.id === id)?.label ?? id;
    const vals = Array.isArray(r.v) ? r.v.map(lab).join('/') : CHOICE_TYPES.includes(q.type) ? lab(r.v) : String(r.v ?? '');
    const multi = q.type === 'multi';
    const t = {
      eq: `${pos}=${vals}`, neq: `${pos}!=${vals}`,
      in: multi ? `${pos} 포함 ${vals}` : `${pos}=${vals}`, nin: `${pos}!=${vals}`,
      has: `${pos} 포함 ${vals}`, nhas: `${pos} 미포함 ${vals}`, hasAll: `${pos} 전부포함 ${vals}`,
      gt: `${pos}>${vals}`, gte: `${pos}>=${vals}`, lt: `${pos}<${vals}`, lte: `${pos}<=${vals}`,
      answered: `${pos} 응답`, empty: `${pos} 무응답`,
    }[r.is];
    if (t) parts.push(t);
  }
  return parts.join(cond.match === 'any' ? ' | ' : ' & ');
}

export function formToText(form) {
  const out = [];
  out.push('# ' + (form.title || '새 폼'));
  if (form.description) form.description.split('\n').forEach((l, i) => out.push((i === 0 ? '설명: ' : '') + l));
  out.push('방식: ' + (LAYOUT_TEXT[form.layout] || '한 문항씩'));
  if (form.accent && form.accent !== '#2f6bff') out.push('색: ' + form.accent);
  if (form.submitLabel && form.submitLabel !== '제출') out.push('제출: ' + form.submitLabel);
  if (form.thanksMessage && form.thanksMessage !== '응답해 주셔서 감사합니다.') out.push('마무리: ' + form.thanksMessage);
  if (form.closed) out.push('상태: 마감');
  out.push('');

  const toPos = (s) => String(s || '').replace(/\{\{\s*([\w-]+)\s*\}\}/g, (w, id) => {
    const i = form.questions.findIndex((q) => q.id === id);
    return i < 0 ? w : '{{' + (i + 1) + '}}';
  });

  form.questions.forEach((q, i) => {
    let tag = TYPE_TEXT[q.type] || '주관식';
    if (q.type === 'scale') tag += ` ${q.min}~${q.max}${q.minLabel || q.maxLabel ? ` ${q.minLabel || ''}~${q.maxLabel || ''}` : ''}`;
    if (q.type === 'number' && (q.min != null || q.max != null)) tag += ` ${q.min ?? ''}~${q.max ?? ''}`;
    out.push(`${i + 1}. ${q.label} [${tag}]${q.required ? ' *' : ''}`);
    const c = condText(form, q.showIf);
    if (c) out.push('조건: ' + c);
    if (q.help) out.push('설명: ' + q.help);
    if (q.placeholder) out.push('안내: ' + q.placeholder);
    (q.options || []).forEach((o) => out.push('- ' + o.label));
    out.push('');
  });

  if (form.outcomes.length) {
    out.push('결과:');
    for (const o of form.outcomes) {
      const c = condText(form, o.when);
      out.push(`- ${o.emoji ? o.emoji + ' ' : ''}${o.title}${c ? ' | ' + c : ''}`);
      toPos(o.body).split('\n').forEach((l) => out.push(l ? '  ' + l : ''));
      if (o.linkUrl) out.push(`  링크: ${o.linkUrl}${o.linkLabel ? ' ' + o.linkLabel : ''}`);
    }
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
