// 단독 HTML로 내보내는 폼 런타임의 소스 문자열.
// 규칙: 이 파일의 문자열 안에는 백틱(`)과 달러-중괄호를 쓰지 않는다. (ES5 스타일 유지)
// LOGIC_SRC 는 관리자 화면의 "경우의 수 점검"에서도 똑같이 실행해서 쓴다.

export const LOGIC_SRC = String.raw`
var FF = (function () {
  function isArr(v) { return Object.prototype.toString.call(v) === '[object Array]'; }
  function isEmpty(v) { return v === undefined || v === null || v === '' || (isArr(v) && v.length === 0); }
  function has(arr, x) { for (var i = 0; i < arr.length; i++) { if (String(arr[i]) === String(x)) return true; } return false; }
  function toNum(v) { if (v === '' || v === null || v === undefined || isArr(v)) return NaN; return Number(v); }

  function evalRule(r, a) {
    var v = a[r.q], t = r.v, e = isEmpty(v), i, n, m, arr;
    switch (r.is) {
      case 'answered': return !e;
      case 'empty': return e;
      case 'eq':
        if (e) return false;
        if (isArr(v)) return v.length === 1 && String(v[0]) === String(t);
        n = toNum(v); m = toNum(t);
        if (!isNaN(n) && !isNaN(m)) return n === m;
        return String(v) === String(t);
      case 'neq': return !evalRule({ q: r.q, is: 'eq', v: t }, a);
      case 'in':
        if (e) return false;
        if (!isArr(t)) t = [t];
        if (isArr(v)) { for (i = 0; i < v.length; i++) { if (has(t, v[i])) return true; } return false; }
        return has(t, v);
      case 'nin': return !evalRule({ q: r.q, is: 'in', v: t }, a);
      case 'has':
        if (e) return false;
        return isArr(v) ? has(v, t) : String(v) === String(t);
      case 'nhas': return !evalRule({ q: r.q, is: 'has', v: t }, a);
      case 'hasAll':
        if (e) return false;
        if (!isArr(t)) t = [t];
        arr = isArr(v) ? v : [v];
        for (i = 0; i < t.length; i++) { if (!has(arr, t[i])) return false; }
        return true;
      case 'gt': n = toNum(v); m = toNum(t); return !isNaN(n) && !isNaN(m) && n > m;
      case 'gte': n = toNum(v); m = toNum(t); return !isNaN(n) && !isNaN(m) && n >= m;
      case 'lt': n = toNum(v); m = toNum(t); return !isNaN(n) && !isNaN(m) && n < m;
      case 'lte': n = toNum(v); m = toNum(t); return !isNaN(n) && !isNaN(m) && n <= m;
    }
    return false;
  }

  function evalCond(c, a) {
    if (!c || !c.rules || !c.rules.length) return true;
    var any = c.match === 'any';
    for (var i = 0; i < c.rules.length; i++) {
      var ok = evalRule(c.rules[i], a);
      if (any && ok) return true;
      if (!any && !ok) return false;
    }
    return !any;
  }

  // 위에서부터 차례로 보면서, 조건이 맞는 문항만 남긴다. 숨겨진 문항의 답은 버린다.
  function visibleQuestions(form, raw) {
    var a = {}, list = [];
    for (var i = 0; i < form.questions.length; i++) {
      var q = form.questions[i];
      if (evalCond(q.showIf, a)) {
        list.push(q);
        if (raw[q.id] !== undefined) a[q.id] = raw[q.id];
      }
    }
    return { list: list, answers: a };
  }

  function pickOutcome(form, a) {
    for (var i = 0; i < form.outcomes.length; i++) {
      if (evalCond(form.outcomes[i].when, a)) return form.outcomes[i];
    }
    return null;
  }

  function optLabel(q, id) {
    for (var i = 0; i < (q.options || []).length; i++) { if (String(q.options[i].id) === String(id)) return q.options[i].label; }
    return String(id);
  }

  function readable(q, v) {
    if (isEmpty(v)) return '';
    if (q.type === 'single' || q.type === 'select') return optLabel(q, v);
    if (q.type === 'multi') {
      var out = [];
      for (var i = 0; i < v.length; i++) out.push(optLabel(q, v[i]));
      return out.join(', ');
    }
    return String(v);
  }

  function fill(text, form, a) {
    return String(text || '').replace(/\{\{\s*([\w-]+)\s*\}\}/g, function (m, id) {
      for (var i = 0; i < form.questions.length; i++) {
        if (form.questions[i].id === id) return readable(form.questions[i], a[id]);
      }
      return '';
    });
  }

  // ---- 경우의 수 전수 점검 (관리자 화면용) ----
  function refsFor(form, qid) {
    var refs = [];
    function scan(c) {
      if (!c || !c.rules) return;
      for (var i = 0; i < c.rules.length; i++) { if (c.rules[i].q === qid) refs.push(c.rules[i]); }
    }
    for (var i = 0; i < form.questions.length; i++) scan(form.questions[i].showIf);
    for (var j = 0; j < form.outcomes.length; j++) scan(form.outcomes[j].when);
    return refs;
  }

  function candidates(form, q) {
    var refs = refsFor(form, q.id), i, c = [];
    var wantsEmpty = !q.required;
    var usesEmptiness = false;
    for (i = 0; i < refs.length; i++) { if (refs[i].is === 'answered' || refs[i].is === 'empty') usesEmptiness = true; }
    if (q.type === 'single' || q.type === 'select') {
      for (i = 0; i < q.options.length; i++) c.push(q.options[i].id);
    } else if (q.type === 'multi') {
      for (i = 0; i < q.options.length; i++) c.push([q.options[i].id]);
      if (q.options.length > 1) { var all = []; for (i = 0; i < q.options.length; i++) all.push(q.options[i].id); c.push(all); }
    } else if (q.type === 'scale') {
      for (var s = q.min; s <= q.max; s++) c.push(s);
    } else if (q.type === 'number') {
      var set = {}, vals = [];
      for (i = 0; i < refs.length; i++) {
        var t = Number(refs[i].v);
        if (!isNaN(t)) { var ts = [t - 1, t, t + 1]; for (var k = 0; k < 3; k++) { if (!set[ts[k]]) { set[ts[k]] = 1; vals.push(ts[k]); } } }
      }
      vals.sort(function (x, y) { return x - y; });
      c = vals.length ? vals : [q.min != null ? q.min : 0];
    } else {
      c.push('x');
    }
    if (wantsEmpty && usesEmptiness) c.push(undefined);
    return c;
  }

  function copy(o) { var r = {}; for (var k in o) r[k] = o[k]; return r; }

  function enumerate(form, cap) {
    cap = cap || 2000;
    var rows = [], truncated = false, qs = form.questions;
    function rec(i, a, path) {
      if (rows.length >= cap) { truncated = true; return; }
      while (i < qs.length && !evalCond(qs[i].showIf, a)) i++;
      if (i >= qs.length) { var o = pickOutcome(form, a); rows.push({ path: path, outcome: o ? o.id : null }); return; }
      var q = qs[i], cs = candidates(form, q);
      for (var k = 0; k < cs.length; k++) {
        var a2 = copy(a), p2 = path.slice();
        if (cs[k] !== undefined) a2[q.id] = cs[k];
        p2.push({ q: q.id, v: cs[k] });
        rec(i + 1, a2, p2);
        if (truncated) return;
      }
    }
    rec(0, {}, []);
    return { rows: rows, truncated: truncated };
  }

  return { isEmpty: isEmpty, evalRule: evalRule, evalCond: evalCond, visibleQuestions: visibleQuestions,
           pickOutcome: pickOutcome, readable: readable, fill: fill, enumerate: enumerate };
})();
`;

export const UI_SRC = String.raw`
(function () {
  var form = window.__FORM__;
  var cfg = window.__CFG__ || {};
  var root = document.getElementById('app');
  var answers = {};
  var curId = null;
  var submitting = false;
  var blocks = {};
  var ui = {};
  var done = {};
  var lastShown = 0;
  var initialized = false;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    if (kids) {
      for (var i = 0; i < kids.length; i++) {
        var c = kids[i];
        if (c === null || c === undefined || c === false) continue;
        n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return n;
  }

  function qById(id) {
    for (var i = 0; i < form.questions.length; i++) { if (form.questions[i].id === id) return form.questions[i]; }
    return null;
  }

  function setAns(q, val, advance) {
    if (FF.isEmpty(val)) delete answers[q.id]; else answers[q.id] = val;
    blocks[q.id].err.textContent = '';
    if (form.layout === 'flow' && (q.type === 'single' || q.type === 'select' || q.type === 'scale')) done[q.id] = !FF.isEmpty(val);
    refresh();
    if (advance && form.layout === 'step' && curId === q.id) {
      var list = FF.visibleQuestions(form, answers).list;
      var idx = indexIn(list, curId);
      if (idx >= 0 && idx < list.length - 1) setTimeout(function () { if (curId === q.id) next(); }, 200);
    }
  }

  function indexIn(list, id) {
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) return i; }
    return -1;
  }

  function buildControl(q) {
    var i, wrap;
    if (q.type === 'single' || q.type === 'multi') {
      var multi = q.type === 'multi';
      wrap = el('div', { class: 'opts' });
      for (i = 0; i < q.options.length; i++) {
        (function (o) {
          var input = el('input', { type: multi ? 'checkbox' : 'radio', name: 'f_' + q.id, value: o.id });
          input.addEventListener('change', function () {
            if (multi) {
              var cur = (answers[q.id] || []).slice();
              var at = cur.indexOf(o.id);
              if (input.checked && at < 0) cur.push(o.id);
              if (!input.checked && at >= 0) cur.splice(at, 1);
              var ordered = [];
              for (var k = 0; k < q.options.length; k++) { if (cur.indexOf(q.options[k].id) >= 0) ordered.push(q.options[k].id); }
              setAns(q, ordered, false);
            } else {
              setAns(q, o.id, true);
            }
          });
          wrap.appendChild(el('label', { class: 'opt' }, [input, el('span', { class: 'mark' }), el('span', { class: 'txt', text: o.label })]));
        })(q.options[i]);
      }
      return wrap;
    }
    if (q.type === 'select') {
      var sel = el('select', { class: 'inp' }, [el('option', { value: '', text: '선택해 주세요' })]);
      for (i = 0; i < q.options.length; i++) sel.appendChild(el('option', { value: q.options[i].id, text: q.options[i].label }));
      sel.addEventListener('change', function () { setAns(q, sel.value, false); });
      return sel;
    }
    if (q.type === 'scale') {
      wrap = el('div', { class: 'scalewrap' });
      var row = el('div', { class: 'scale' });
      for (var s = q.min; s <= q.max; s++) {
        (function (n) {
          row.appendChild(el('button', { type: 'button', class: 'sc', 'data-v': String(n), text: String(n),
            onclick: function () { setAns(q, n, true); } }));
        })(s);
      }
      wrap.appendChild(row);
      if (q.minLabel || q.maxLabel) wrap.appendChild(el('div', { class: 'scalelabels' }, [el('span', { text: q.minLabel || '' }), el('span', { text: q.maxLabel || '' })]));
      return wrap;
    }
    if (q.type === 'longtext') {
      var ta = el('textarea', { class: 'inp', rows: '4', placeholder: q.placeholder || '' });
      ta.addEventListener('input', function () { setAns(q, ta.value.replace(/^\s+|\s+$/g, '') === '' ? '' : ta.value, false); });
      return ta;
    }
    var type = q.type === 'number' ? 'number' : q.type === 'date' ? 'date' : 'text';
    var inp = el('input', { class: 'inp', type: type, placeholder: q.placeholder || '', step: type === 'number' ? 'any' : null,
      min: type === 'number' && q.min != null ? String(q.min) : null, max: type === 'number' && q.max != null ? String(q.max) : null });
    inp.addEventListener('input', function () {
      var v = inp.value;
      if (type === 'number') v = v === '' || isNaN(Number(v)) ? '' : Number(v);
      else if (String(v).replace(/^\s+|\s+$/g, '') === '') v = '';
      setAns(q, v, false);
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        if (form.layout === 'step') { e.preventDefault(); next(); }
        else if (form.layout === 'flow') { e.preventDefault(); flowNext(q); }
      }
    });
    return inp;
  }

  function buildQuestion(q, n) {
    var err = el('div', { class: 'qerr', role: 'alert' });
    var numNode = form.layout !== 'step' ? el('span', { class: 'qnum', text: String(n) + '.' }) : null;
    var head = el('div', { class: 'qlabel' }, [
      numNode,
      el('span', { text: q.label }),
      q.required ? el('span', { class: 'req', text: '*' }) : null
    ]);
    var fb = form.layout === 'flow' ? el('button', { type: 'button', class: 'btn ghost flowbtn', onclick: function () { flowNext(q); } }) : null;
    var node = el('div', { class: 'q', 'data-q': q.id }, [head, q.help ? el('div', { class: 'qhelp', text: q.help }) : null, buildControl(q), err, fb ? el('div', { class: 'flowrow' }, [fb]) : null]);
    blocks[q.id] = { node: node, err: err, num: numNode, fb: fb };
    return node;
  }

  function validateOne(q) {
    var v = answers[q.id];
    if (q.required && FF.isEmpty(v)) { blocks[q.id].err.textContent = '꼭 답해 주세요.'; return false; }
    if (q.type === 'number' && !FF.isEmpty(v)) {
      if (q.min != null && v < q.min) { blocks[q.id].err.textContent = q.min + ' 이상으로 입력해 주세요.'; return false; }
      if (q.max != null && v > q.max) { blocks[q.id].err.textContent = q.max + ' 이하로 입력해 주세요.'; return false; }
    }
    return true;
  }

  function syncInputs() {
    // 선택 상태 표시 (척도 버튼)
    for (var i = 0; i < form.questions.length; i++) {
      var q = form.questions[i];
      if (q.type !== 'scale') continue;
      var btns = blocks[q.id].node.querySelectorAll('.sc');
      for (var b = 0; b < btns.length; b++) {
        var on = String(answers[q.id]) === btns[b].getAttribute('data-v');
        btns[b].className = on ? 'sc on' : 'sc';
      }
    }
  }

  function flowNext(q) {
    if (!validateOne(q)) return;
    done[q.id] = true;
    refresh();
  }

  function updateFlowBtn(q) {
    var fb = blocks[q.id].fb;
    if (!fb) return;
    var has = !FF.isEmpty(answers[q.id]);
    var auto = q.type === 'single' || q.type === 'select' || q.type === 'scale';
    var row = fb.parentNode;
    if (done[q.id]) { fb.hidden = true; row.hidden = true; return; }
    row.hidden = false;
    if (auto) {
      fb.hidden = !(!q.required && !has);
      row.hidden = fb.hidden;
      fb.textContent = '건너뛰기';
      fb.disabled = false;
    } else {
      fb.hidden = false;
      fb.textContent = has ? '다음' : (q.required ? '다음' : '건너뛰기');
      fb.disabled = !!q.required && !has;
    }
  }

  function refresh() {
    var vq = FF.visibleQuestions(form, answers);
    var vis = {};
    for (var i = 0; i < vq.list.length; i++) vis[vq.list[i].id] = true;
    if (!curId || !vis[curId]) curId = vq.list.length ? vq.list[0].id : null;
    var flow = form.layout === 'flow';
    var firstOpen = -1;
    if (flow) {
      for (var f = 0; f < vq.list.length; f++) { if (!done[vq.list[f].id]) { firstOpen = f; break; } }
    }
    var shown = 0;
    for (var j = 0; j < form.questions.length; j++) {
      var q = form.questions[j];
      var idxInList = indexIn(vq.list, q.id);
      if (vis[q.id]) { if (blocks[q.id].num) blocks[q.id].num.textContent = (idxInList + 1) + '.'; }
      var show;
      if (form.layout === 'step') show = !!vis[q.id] && q.id === curId;
      else if (flow) show = !!vis[q.id] && (firstOpen === -1 || idxInList <= firstOpen);
      else show = !!vis[q.id];
      if (show) shown++;
      blocks[q.id].node.hidden = !show;
      if (flow && vis[q.id]) updateFlowBtn(q);
    }
    var idx = indexIn(vq.list, curId);
    var last = idx === vq.list.length - 1;
    if (form.layout === 'step') {
      ui.back.hidden = idx <= 0;
      ui.next.textContent = last ? (form.submitLabel || '제출') : '다음';
      ui.bar.style.width = (vq.list.length ? Math.round((idx / vq.list.length) * 100) : 0) + '%';
      ui.step.textContent = vq.list.length ? (idx + 1) + ' / ' + vq.list.length : '';
      ui.desc.hidden = !(form.description && idx <= 0);
    } else {
      ui.back.hidden = true;
      ui.next.textContent = form.submitLabel || '제출';
      ui.barwrap.hidden = true;
      ui.nav.hidden = flow && firstOpen !== -1;
    }
    if (flow && initialized && shown > lastShown) {
      var target = firstOpen === -1 ? ui.nav : blocks[vq.list[firstOpen].id].node;
      setTimeout(function () { if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: firstOpen === -1 ? 'center' : 'start' }); }, 60);
    }
    lastShown = shown;
    syncInputs();
  }

  function next() {
    if (submitting) return;
    var vq = FF.visibleQuestions(form, answers);
    if (form.layout !== 'step') return submit();
    var q = qById(curId);
    if (q && !validateOne(q)) return;
    var idx = indexIn(vq.list, curId);
    if (idx >= vq.list.length - 1) return submit();
    curId = vq.list[idx + 1].id;
    refresh();
    window.scrollTo(0, 0);
  }

  function back() {
    var vq = FF.visibleQuestions(form, answers);
    var idx = indexIn(vq.list, curId);
    if (idx > 0) { curId = vq.list[idx - 1].id; refresh(); window.scrollTo(0, 0); }
  }

  function submit() {
    var vq = FF.visibleQuestions(form, answers);
    var firstBad = null;
    for (var i = 0; i < vq.list.length; i++) {
      if (!validateOne(vq.list[i]) && !firstBad) firstBad = vq.list[i];
    }
    if (firstBad) {
      if (form.layout === 'step') { curId = firstBad.id; refresh(); }
      blocks[firstBad.id].node.scrollIntoView({ block: 'center' });
      return;
    }
    var out = FF.pickOutcome(form, vq.answers);
    var read = {};
    for (var k = 0; k < vq.list.length; k++) read[vq.list[k].id] = FF.readable(vq.list[k], vq.answers[vq.list[k].id]);
    var payload = { answers: vq.answers, readable: read, outcome: out ? out.id : null, formVersion: form.version || 1 };
    if (!cfg.submitUrl) return showResult(out, vq.answers);
    submitting = true;
    ui.next.disabled = true;
    ui.next.textContent = '보내는 중…';
    ui.sendErr.textContent = '';
    fetch(cfg.submitUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json().catch(function () { return {}; }); })
      .then(function () { submitting = false; showResult(out, vq.answers); })
      .catch(function () {
        submitting = false;
        ui.next.disabled = false;
        refresh();
        ui.sendErr.textContent = '전송에 실패했어요. 잠시 후 다시 눌러 주세요.';
      });
  }

  function showResult(out, a) {
    var body = out ? FF.fill(out.body, form, a) : FF.fill(form.thanksMessage, form, a);
    var title = out && out.title ? FF.fill(out.title, form, a) : '제출이 완료됐어요';
    var card = el('div', { class: 'result' }, [
      out && out.emoji ? el('div', { class: 'remoji', text: out.emoji }) : null,
      el('h2', { class: 'rtitle', text: title }),
      body ? el('div', { class: 'rbody', text: body }) : null,
      out && out.linkUrl ? el('a', { class: 'btn primary', href: out.linkUrl, target: '_blank', rel: 'noopener noreferrer', text: out.linkLabel || '바로가기' }) : null,
      cfg.retry === false ? null : el('button', { type: 'button', class: 'btn ghost', text: '처음부터 다시', onclick: function () { answers = {}; curId = null; build(); } })
    ]);
    root.innerHTML = '';
    root.appendChild(wrapCard([card]));
    window.scrollTo(0, 0);
  }

  function wrapCard(kids) {
    var banner = cfg.preview ? el('div', { class: 'banner', text: '미리보기 · 여기서 낸 응답은 저장되지 않아요' }) : null;
    return el('div', { class: 'shell' }, [banner, el('div', { class: 'card' }, kids)]);
  }

  function build() {
    root.innerHTML = '';
    blocks = {};
    done = {};
    lastShown = 0;
    initialized = false;
    document.body.className = 'lay-' + (form.layout || 'step');
    if (form.closed && !cfg.preview) {
      root.appendChild(wrapCard([el('h1', { class: 'title', text: form.title }), el('div', { class: 'desc', text: '이 폼은 응답이 마감되었어요.' })]));
      return;
    }
    if (!form.questions.length) {
      root.appendChild(wrapCard([el('h1', { class: 'title', text: form.title }), el('div', { class: 'desc', text: '아직 문항이 없어요.' })]));
      return;
    }
    ui.desc = el('div', { class: 'desc', text: form.description || '' });
    ui.bar = el('div', { class: 'bar' });
    ui.barwrap = el('div', { class: 'barwrap' }, [ui.bar]);
    ui.step = el('div', { class: 'step' });
    ui.back = el('button', { type: 'button', class: 'btn ghost', text: '이전', onclick: back });
    ui.next = el('button', { type: 'button', class: 'btn primary', text: '다음', onclick: next });
    ui.sendErr = el('div', { class: 'qerr center', role: 'alert' });
    var qs = el('div', { class: 'qs' });
    for (var i = 0; i < form.questions.length; i++) qs.appendChild(buildQuestion(form.questions[i], i + 1));
    var nav = el('div', { class: 'nav' }, [ui.back, ui.next]);
    ui.nav = nav;
    var head = el('div', { class: 'head' }, [el('h1', { class: 'title', text: form.title }), form.layout !== 'step' ? el('div', { class: 'desc', text: form.description || '' }) : ui.desc]);
    var top = form.layout === 'step' ? [ui.barwrap, ui.step] : [];
    root.appendChild(wrapCard([head].concat(top, [qs, ui.sendErr, nav])));
    refresh();
    initialized = true;
  }

  if (cfg.accent || form.accent) document.documentElement.style.setProperty('--accent', form.accent || '#2f6bff');
  build();
})();
`;

export const CSS_SRC = String.raw`
:root{--accent:#2f6bff;--ink:#16181d;--sub:#5b6270;--line:#e3e6ec;--bg:#f4f5f8;--card:#fff;--err:#d93a3a}
*{box-sizing:border-box}
html,body{margin:0}
body{background:var(--bg);color:var(--ink);font-family:Pretendard,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;font-size:18px;line-height:1.6;-webkit-text-size-adjust:100%}
.shell{max-width:680px;margin:0 auto;padding:20px 16px 60px}
.banner{background:#fff6d6;border:1px solid #f0dd8c;color:#6b5a00;border-radius:10px;padding:8px 14px;font-size:14px;margin-bottom:12px;text-align:center}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:32px 28px;box-shadow:0 4px 24px rgba(20,30,60,.05)}
.title{font-size:28px;line-height:1.35;margin:0 0 6px;letter-spacing:-.02em;word-break:keep-all}
.desc{color:var(--sub);font-size:17px;margin:4px 0 18px;white-space:pre-wrap;word-break:keep-all}
.desc[hidden]{display:none}
.barwrap{height:6px;background:var(--line);border-radius:6px;overflow:hidden;margin:14px 0 6px}
.bar{height:100%;background:var(--accent);border-radius:6px;transition:width .3s}
.step{font-size:14px;color:var(--sub);margin-bottom:14px;text-align:right}
.q[hidden]{display:none}
.q{margin:22px 0}
.qlabel{font-size:22px;font-weight:700;line-height:1.4;letter-spacing:-.01em;margin-bottom:6px;word-break:keep-all}
.qnum{color:var(--accent);margin-right:6px}
.req{color:var(--err);margin-left:4px}
.qhelp{color:var(--sub);font-size:15px;margin-bottom:12px;white-space:pre-wrap}
.qerr{color:var(--err);font-size:15px;min-height:22px;margin-top:6px}
.qerr.center{text-align:center}
.opts{display:grid;gap:10px;margin-top:12px}
.opt{display:flex;align-items:center;gap:14px;border:2px solid var(--line);border-radius:14px;padding:15px 18px;cursor:pointer;transition:border-color .15s,background .15s;background:#fff}
.opt:hover{border-color:#c4cad6}
.opt input{position:absolute;opacity:0;pointer-events:none}
.opt .mark{flex:none;width:22px;height:22px;border:2px solid #b9bfcc;border-radius:50%;position:relative;background:#fff}
.opt input[type=checkbox]+.mark{border-radius:6px}
.opt .txt{font-size:19px;word-break:keep-all}
.opt:has(input:checked){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 8%,#fff)}
.opt input:checked+.mark{border-color:var(--accent);background:var(--accent)}
.opt input:checked+.mark::after{content:"";position:absolute;left:6px;top:2px;width:6px;height:11px;border:solid #fff;border-width:0 2.5px 2.5px 0;transform:rotate(45deg)}
.opt input:focus-visible+.mark{outline:3px solid color-mix(in srgb,var(--accent) 35%,transparent);outline-offset:2px}
.inp{width:100%;font:inherit;font-size:19px;padding:14px 16px;border:2px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);margin-top:10px}
.inp:focus{outline:none;border-color:var(--accent)}
textarea.inp{resize:vertical;min-height:110px}
.scale{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.sc{flex:1 1 0;min-width:46px;font:inherit;font-size:19px;font-weight:600;padding:13px 0;border:2px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);cursor:pointer}
.sc:hover{border-color:#c4cad6}
.sc.on{background:var(--accent);border-color:var(--accent);color:#fff}
.scalelabels{display:flex;justify-content:space-between;color:var(--sub);font-size:14px;margin-top:8px}
.nav{display:flex;gap:10px;justify-content:space-between;margin-top:26px}
.nav .btn.primary{margin-left:auto}
.btn{font:inherit;font-size:18px;font-weight:700;padding:14px 26px;border-radius:12px;border:2px solid transparent;cursor:pointer;text-decoration:none;display:inline-block;text-align:center}
.btn[hidden]{display:none}
.btn.primary{background:var(--accent);color:#fff}
.btn.primary:hover{filter:brightness(1.07)}
.btn.primary:disabled{opacity:.6;cursor:default}
.btn.ghost{background:#fff;color:var(--sub);border-color:var(--line)}
@keyframes fin{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.lay-flow .q{margin:0;padding:22px 0;border-bottom:1px solid var(--line);animation:fin .4s ease;scroll-margin-top:14px}
.lay-flow .qs .q:first-child{padding-top:6px}
.lay-flow .nav{margin-top:24px;animation:fin .4s ease}
.flowrow{margin-top:14px;text-align:right}
.flowbtn{padding:10px 22px;font-size:16px}
.flowbtn[hidden],.flowrow[hidden],.nav[hidden]{display:none}
.flowbtn:disabled{opacity:.45;cursor:default}
.result{text-align:center;padding:12px 0}
.remoji{font-size:64px;line-height:1.1;margin-bottom:8px}
.rtitle{font-size:28px;margin:0 0 14px;letter-spacing:-.02em;word-break:keep-all}
.rbody{text-align:left;white-space:pre-wrap;font-size:18px;background:#f8f9fb;border-radius:14px;padding:18px 20px;margin:0 0 22px;word-break:keep-all}
.result .btn{margin:4px 5px}
@media(max-width:520px){.card{padding:24px 18px;border-radius:16px}.title{font-size:24px}.qlabel{font-size:20px}}
`;
