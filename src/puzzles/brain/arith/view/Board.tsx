import { useMemo } from 'react';
import { josa } from '../../../../core/korean';
import type { BoardProps } from '../../../registry';
import type { AnswerState } from '../../common/answer';
import { AnswerField, Prompt } from '../../common/view/parts';
import { checkExpr, normalizeExpr } from '../logic';
import { promptText } from '../text';
import type { ArithPuzzle } from '../types';
import './arith.css';

const OPS: { label: string; ins: string; aria: string }[] = [
  { label: '+', ins: ' + ', aria: '더하기' },
  { label: '−', ins: ' - ', aria: '빼기' },
  { label: '×', ins: ' × ', aria: '곱하기' },
  { label: '÷', ins: ' ÷ ', aria: '나누기' },
  { label: '(', ins: '(', aria: '여는 괄호' },
  { label: ')', ins: ')', aria: '닫는 괄호' },
];

export default function ArithBoard({ rec, state, dispatch, readOnly }: BoardProps) {
  const p = rec.puzzle as ArithPuzzle;
  const st = state as AnswerState;
  const value = st.value;
  const set = (v: string) => dispatch({ t: 'answer', value: v });

  // 입력에 쓴 수를 세어, 이미 쓴 수 단추를 흐리게
  const usedFlags = useMemo(() => {
    const used = (normalizeExpr(value).match(/\d+/g) ?? []).map(Number);
    const left = [...used];
    return p.nums.map((n) => {
      const i = left.indexOf(n);
      if (i < 0) return false;
      left.splice(i, 1);
      return true;
    });
  }, [value, p.nums]);

  const fb = useMemo(() => checkExpr(value, p.nums, p.target), [value, p.nums, p.target]);

  const append = (s: string) => {
    if (readOnly) return;
    let v = value;
    // 숫자 바로 뒤에 숫자를 넣으면 띄어 쓴다 (이어 붙이기로 읽히지 않게 파서가 알려 준다)
    if (/^\d/.test(s) && /\d$/.test(v)) v += ' ';
    set((v + s).replace(/\s{2,}/g, ' ').replace(/^\s+/, ''));
  };
  const back = () => {
    if (readOnly) return;
    set(value.replace(/\s+$/, '').replace(/(\d+|.)$/u, '').replace(/\s+$/, ''));
  };

  let tone = 'muted';
  let text = '수와 기호를 눌러 식을 만들거나 직접 입력하세요.';
  if (fb.status === 'error') {
    tone = fb.incomplete ? 'muted' : 'bad';
    text = fb.msg;
  } else if (fb.status === 'wrong') {
    tone = 'bad';
    text = fb.msg;
  } else if (fb.status === 'ok') {
    tone = 'ok';
    text = readOnly ? `계산하면 ${josa(String(p.target), '이에요', '예요')}.` : `목표 값 ${josa(String(p.target), '이', '가')} 만들어졌어요. ‘정답 확인’을 누르세요.`;
  }

  return (
    <div className="bp-board arith-board">
      <Prompt text={promptText(p)} />
      <div className="arith-head">
        <div className="arith-nums" role="group" aria-label="주어진 수">
          {p.nums.map((n, i) => (
            <button
              key={i}
              type="button"
              className={`arith-num num${usedFlags[i] ? ' used' : ''}`}
              onClick={() => append(String(n))}
              disabled={readOnly}
              aria-label={`${n} 넣기`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="arith-target">
          <span className="arith-target-label">목표</span>
          <span className="arith-target-value num">{p.target}</span>
        </div>
      </div>
      <AnswerField value={value} onChange={set} readOnly={readOnly} placeholder="예: (8 - 2) × 4" label="식" />
      <div className={`arith-feedback ${tone}`} aria-live="polite">{text}</div>
      {!readOnly && (
        <div className="arith-keys" role="group" aria-label="기호">
          {OPS.map((o) => (
            <button key={o.label} type="button" className="arith-key num" onClick={() => append(o.ins)} aria-label={o.aria}>
              {o.label}
            </button>
          ))}
          <button type="button" className="arith-key" onClick={back} aria-label="한 글자 지우기" disabled={!value}>
            ⌫
          </button>
          <button type="button" className="arith-key wide" onClick={() => set('')} disabled={!value}>
            모두 지우기
          </button>
        </div>
      )}
    </div>
  );
}
