import { useEffect, useMemo, useState } from 'react';
import type { BoardProps } from '../../registry';
import { colOf, rowOf, VARIANT_NAME, VARIANT_RULE } from '../grid';
import { conflicts, geoOf, givensOf, type SudokuMove, type SudokuState } from '../model';
import { SudokuGrid } from './SudokuGrid';

export default function SudokuBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const st = state as SudokuState;
  const givens = useMemo(() => givensOf(rec), [rec]);
  const [sel, setSel] = useState<number | null>(() => givens.findIndex((v) => !v));
  const [noteMode, setNoteMode] = useState(false);
  const [askAuto, setAskAuto] = useState(false);
  const geo = useMemo(() => geoOf(rec), [rec]);
  const bad = useMemo(() => conflicts(st.values, geo), [st.values, geo]);
  const send = (m: SudokuMove) => !readOnly && dispatch(m);

  const input = (d: number, asNote = noteMode) => {
    if (sel === null || givens[sel]) return;
    if (d === 0) send({ t: 'set', cell: sel, d: 0 });
    else if (asNote) send({ t: 'note', cell: sel, d });
    else send({ t: 'set', cell: sel, d: st.values[sel] === d ? 0 : d });
  };

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onUndo();
        return;
      }
      const move = (dr: number, dc: number) => {
        e.preventDefault();
        setSel((s) => {
          const c = s ?? 0;
          const r = (rowOf(c) + dr + 9) % 9, cc = (colOf(c) + dc + 9) % 9;
          return r * 9 + cc;
        });
      };
      if (e.key === 'ArrowUp' || e.key === 'w') return move(-1, 0);
      if (e.key === 'ArrowDown' || e.key === 's') return move(1, 0);
      if (e.key === 'ArrowLeft' || e.key === 'a') return move(0, -1);
      if (e.key === 'ArrowRight' || e.key === 'd') return move(0, 1);
      if (e.key === 'n' || e.key === 'N') return setNoteMode((m) => !m);
      const digit = /^Digit([0-9])$/.exec(e.code)?.[1] ?? /^Numpad([0-9])$/.exec(e.code)?.[1];
      if (digit !== undefined) {
        e.preventDefault();
        input(Number(digit), e.shiftKey ? true : noteMode);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        input(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const counts = useMemo(() => {
    const c = new Array(10).fill(0);
    st.values.forEach((v) => c[v]++);
    return c;
  }, [st.values]);

  return (
    <div className="sdk-board">
      {geo.variant !== 'classic' && (
        <p className="sdk-variant-rule"><b>{VARIANT_NAME[geo.variant]}</b>{VARIANT_RULE[geo.variant].replace(/^[^:]+:\s*/, '')}</p>
      )}
      <SudokuGrid
        geo={geo}
        values={st.values}
        givens={givens}
        notes={st.notes}
        selected={readOnly ? null : sel}
        conflicts={bad}
        mark={hintMark}
        onCell={readOnly ? undefined : setSel}
      />
      {!readOnly && (
        <>
          <div className="sdk-tools">
            <button className={`tool${noteMode ? ' on' : ''}`} onClick={() => setNoteMode((m) => !m)} aria-pressed={noteMode}>
              메모 {noteMode ? '켬' : '끔'}
            </button>
            <button className="tool" onClick={() => input(0)}>지우기</button>
            <button className="tool" onClick={onUndo} disabled={!canUndo}>되돌리기</button>
            <button className="tool" onClick={() => setAskAuto(true)}>후보 채우기</button>
          </div>
          {askAuto && (
            <div className="inline-confirm">
              <span>빈칸마다 가능한 후보를 모두 적어요. <b>사용 기록이 남아요.</b></span>
              <button className="btn small primary" onClick={() => { send({ t: 'autofill' }); setAskAuto(false); }}>채우기</button>
              <button className="btn small" onClick={() => setAskAuto(false)}>취소</button>
            </div>
          )}
          <div className="sdk-pad">
            {Array.from({ length: 9 }, (_, i) => i + 1).map((d) => (
              <button key={d} className="pad-key num" onClick={() => input(d)} disabled={counts[d] >= 9 && !noteMode}>
                <span>{d}</span>
                <small>{9 - counts[d] > 0 ? 9 - counts[d] : ''}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
