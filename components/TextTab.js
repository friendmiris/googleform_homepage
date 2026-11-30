'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmBtn } from './api';
import { parseText, formToText, EXAMPLE_TEXT, CHEATSHEET } from '@/lib/textform';

// 텍스트로 쓰면 곧바로 폼이 만들어지는 화면. 오류가 있으면 마지막으로 괜찮았던 폼을 그대로 두고 어디가 문제인지 알려 준다.
export default function TextTab({ form, version, onApply, previewDoc }) {
  const [text, setText] = useState(() => (form.questions.length || form.title !== '새 폼' ? formToText(form) : ''));
  const [res, setRes] = useState({ errors: [], warnings: [] });
  const [help, setHelp] = useState(false);
  const base = useRef(form);
  const touched = useRef(false);
  const taRef = useRef(null);

  useEffect(() => {
    base.current = form; // 저장 직후에는 새 기준으로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  useEffect(() => {
    if (!touched.current) return;
    const t = setTimeout(() => {
      const r = parseText(text, base.current);
      setRes({ errors: r.errors, warnings: r.warnings });
      if (!r.errors.length && r.form.questions.length) onApply(r.form);
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const lineErr = useMemo(() => new Set(res.errors.map((e) => e.line)), [res]);
  const stats = useMemo(() => `${form.questions.length}문항 · 결과 ${form.outcomes.length}개`, [form]);

  const edit = (v) => { touched.current = true; setText(v); };
  const gotoLine = (n) => {
    const ta = taRef.current;
    if (!ta) return;
    const lines = text.split('\n');
    const start = lines.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0);
    ta.focus();
    ta.setSelectionRange(start, start + (lines[n - 1] || '').length);
  };

  return (
    <div className="editor">
      <div>
        <div className="card sect">
          <div className="row" style={{ marginBottom: 8 }}>
            <div className="h2 grow" style={{ margin: 0 }}>텍스트로 적기</div>
            <span className="mute">{stats}</span>
            <button className="btn sm" onClick={() => setHelp((h) => !h)}>{help ? '쓰는 법 닫기' : '쓰는 법'}</button>
          </div>
          {help && (
            <div className="notice info" style={{ marginBottom: 10 }}>
              <table className="cheat">
                <tbody>
                  {CHEATSHEET.map(([a, b]) => (
                    <tr key={a}><th>{a}</th><td>{b}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="sub" style={{ marginTop: 6 }}>Claude나 ChatGPT에게 “이 형식으로 설문 만들어줘”라고 시킨 결과를 그대로 붙여넣어도 돼요.</div>
            </div>
          )}
          <textarea
            ref={taRef}
            className="txt code textform"
            value={text}
            spellCheck={false}
            placeholder={'# 폼 제목\n\n1. 질문 [객관식] *\n- 보기1\n- 보기2\n\n2. 다음 질문 [서술]\n조건: 1=보기1\n\n결과:\n- 🎉 결과 제목 | 1=보기1\n  결과 내용'}
            onChange={(e) => edit(e.target.value)}
          />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => edit(EXAMPLE_TEXT)}>예시 넣어보기</button>
            <ConfirmBtn className="btn" askClassName="btn danger" askLabel="정말? 적은 내용이 사라져요" onConfirm={() => { touched.current = false; setText(formToText(base.current)); setRes({ errors: [], warnings: [] }); }}>다시 불러오기</ConfirmBtn>
            <span className="mute">적는 즉시 오른쪽에 반영돼요 · 반영 후 <b>저장</b>을 눌러야 공개돼요</span>
          </div>
        </div>

        {res.errors.length > 0 && (
          <div className="notice err" style={{ marginBottom: 14 }}>
            <b>이 부분을 고치면 반영돼요 (그 전까지는 이전 폼이 그대로 유지돼요)</b>
            <ul>
              {res.errors.map((e, i) => (
                <li key={i}><a href="#" onClick={(ev) => { ev.preventDefault(); gotoLine(e.line); }}>{e.line}번째 줄</a> · {e.msg}</li>
              ))}
            </ul>
          </div>
        )}
        {res.warnings.length > 0 && (
          <div className="notice warn" style={{ marginBottom: 14 }}>
            <ul>
              {res.warnings.slice(0, 8).map((w, i) => (
                <li key={i}><a href="#" onClick={(ev) => { ev.preventDefault(); gotoLine(w.line); }}>{w.line}번째 줄</a> · {w.msg}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="sub" style={{ marginBottom: 10 }}>
          문항을 지우거나 순서를 바꿔도, 문구가 같은 문항·보기는 예전 응답과 그대로 이어져요. 완전히 지운 문항의 옛 응답은 대시보드에 남지 않고 표에만 남아요.
        </div>
        {lineErr.size > 0 && <div className="mute">오류 줄: {[...lineErr].join(', ')}</div>}
      </div>

      <div className="preview-wrap">
        <div className="row" style={{ marginBottom: 8 }}>
          <span className="h2" style={{ margin: 0 }}>미리보기</span>
          <span className="mute">직접 눌러서 경우의 수를 확인해 보세요</span>
        </div>
        <iframe className="preview-frame" title="미리보기" srcDoc={previewDoc} />
      </div>
    </div>
  );
}
