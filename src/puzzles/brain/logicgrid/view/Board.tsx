import { useState } from 'react';
import type { BoardProps } from '../../../registry';
import { Prompt } from '../../common/view/parts';
import { catDef, clueText } from '../cats';
import type { LogicGridPuzzle, LogicGridState } from '../types';
import './logicgrid.css';

export default function LogicGridBoard({ rec, state, dispatch, readOnly, hintMark }: BoardProps) {
  const p = rec.puzzle as LogicGridPuzzle;
  const st = state as LogicGridState;
  const [sel, setSel] = useState<number | null>(null);
  const names = p.cats[0].values;
  const attrs = p.cats.slice(1);
  const W = attrs.length;
  const hlCells = new Set(hintMark?.cells ?? []);
  const hlUnits = new Set(hintMark?.units ?? []);
  const selI = sel === null ? -1 : Math.floor(sel / W);
  const selC = sel === null ? -1 : sel % W;

  const choose = (v: number) => {
    if (sel === null || readOnly) return;
    dispatch({ t: 'set', cell: sel, v });
    setSel(null);
  };

  return (
    <div className="bp-board lg">
      <Prompt text={p.intro} />
      <div className="lg-scroll">
        <table className="lg-table">
          <thead>
            <tr>
              <th scope="col" className="lg-corner" />
              {attrs.map((c) => <th key={c.id} scope="col">{catDef(c.id).head}</th>)}
            </tr>
          </thead>
          <tbody>
            {names.map((name, i) => (
              <tr key={name} className={selI === i ? 'sel-row' : ''}>
                <th scope="row">{name}</th>
                {attrs.map((c, ci) => {
                  const x = i * W + ci;
                  const v = st.cells[x];
                  const cls = ['lg-cell', sel === x ? 'sel' : '', hlCells.has(x) ? 'hl' : '', v < 0 ? 'empty' : ''].filter(Boolean).join(' ');
                  return (
                    <td key={c.id}>
                      <button
                        type="button"
                        className={cls}
                        disabled={readOnly}
                        aria-label={`${name} ${catDef(c.id).head}: ${v >= 0 ? c.values[v] : '비어 있음'}`}
                        onClick={() => setSel(sel === x ? null : x)}
                      >
                        {v >= 0 ? c.values[v] : '·'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sel !== null && !readOnly && (
        <div className="lg-picker" role="group" aria-label="값 고르기">
          <div className="lg-picker-title">
            <b>{names[selI]}</b> · {catDef(attrs[selC].id).head}
          </div>
          <div className="lg-picker-values">
            {attrs[selC].values.map((val, v) => {
              const usedBy = st.cells.findIndex((w, y) => y % W === selC && w === v && y !== sel);
              return (
                <button
                  key={val}
                  type="button"
                  className={`bp-token${st.cells[sel] === v ? ' on' : ''}${usedBy >= 0 ? ' lg-used' : ''}`}
                  onClick={() => choose(v)}
                  title={usedBy >= 0 ? `${names[Math.floor(usedBy / W)]}에게 이미 넣었어요` : undefined}
                >
                  {val}
                </button>
              );
            })}
            <button type="button" className="bp-token lg-clear" onClick={() => choose(-1)} disabled={st.cells[sel] < 0}>지우기</button>
            <button type="button" className="bp-token lg-clear" onClick={() => setSel(null)}>닫기</button>
          </div>
        </div>
      )}

      <ol className="lg-clues">
        {p.clues.map((c, k) => {
          const struck = st.struck.includes(k);
          return (
            <li key={k} className={`${struck ? 'struck' : ''}${hlUnits.has(`c${k}`) ? ' hl' : ''}`}>
              <button type="button" onClick={() => !readOnly && dispatch({ t: 'strike', k })} disabled={readOnly} aria-pressed={struck}>
                <span className="lg-no num">{k + 1}</span>
                <span className="lg-text">{clueText(p, c)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
