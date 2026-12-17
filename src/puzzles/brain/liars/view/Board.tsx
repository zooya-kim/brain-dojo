import type { BoardProps } from '../../../registry';
import { Meta, Prompt } from '../../common/view/parts';
import { stmtText } from '../logic';
import type { LiarsPuzzle, LiarsState } from '../types';
import './liars.css';

const OPTIONS: { v: number; label: string }[] = [
  { v: 0, label: '모름' },
  { v: 1, label: '참말' },
  { v: 2, label: '거짓말' },
];

export default function LiarsBoard({ rec, state, dispatch, readOnly, hintMark }: BoardProps) {
  const p = rec.puzzle as LiarsPuzzle;
  const st = state as LiarsState;
  const hlCells = new Set(hintMark?.cells ?? []);
  const hlUnits = new Set(hintMark?.units ?? []);
  const honest = st.marks.filter((v) => v === 1).length;
  const liars = st.marks.filter((v) => v === 2).length;
  return (
    <div className="bp-board liars">
      <Prompt text={p.intro} />
      <ol className="liars-list">
        {p.names.map((name, i) => {
          const v = st.marks[i];
          const cls = ['liars-row', v === 1 ? 'is-honest' : v === 2 ? 'is-liar' : '', hlCells.has(i) ? 'hl' : '', hlUnits.has(`s${i}`) ? 'hl-say' : '']
            .filter(Boolean).join(' ');
          return (
            <li key={i} className={cls}>
              <div className="liars-who">
                <span className="liars-name">{name}</span>
                <span className="liars-say">“{stmtText(p, i)}”</span>
              </div>
              <div className="liars-seg" role="radiogroup" aria-label={`${name} 표시`}>
                {OPTIONS.map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    role="radio"
                    aria-checked={v === o.v}
                    className={`liars-opt o${o.v}${v === o.v ? ' on' : ''}`}
                    onClick={() => !readOnly && dispatch({ t: 'mark', i, v: o.v })}
                    disabled={readOnly && v !== o.v}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <Meta>
        <span className="num">참말쟁이 {honest} · 거짓말쟁이 {liars} · 모름 {p.names.length - honest - liars}</span>
        {p.liars !== null && <span className="num"> (거짓말쟁이는 {p.liars}{p.unit})</span>}
      </Meta>
    </div>
  );
}
