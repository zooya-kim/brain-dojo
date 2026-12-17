import { useEffect, useRef, useState } from 'react';
import type { BoardProps } from '../../../registry';
import { cellName } from '../logic';
import type { NuriMove, NuriPuzzle, NuriState } from '../types';
import './nurikabe.css';

/** 빈칸 → 칠하기 → 점 → 빈칸 */
const nextOf = (v: number) => (v + 1) % 3;

export default function NurikabeBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as NuriPuzzle;
  const st = state as NuriState;
  const { w, h } = p;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [fitW, setFitW] = useState(340);
  const [stroke, setStroke] = useState<{ cells: number[]; v: number } | null>(null);
  const drag = useRef<{ v: number; cells: number[] } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFitW(el.clientWidth));
    ro.observe(el);
    setFitW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  // 화면 폭에 맞춤 (375px 화면의 12×12 는 27px). 아주 좁은 화면에서만 24px 아래로 안 내려가고 가로 스크롤
  const cs = Math.max(24, Math.min(48, Math.floor((fitW - 2) / w)));

  const hintCells = new Set(hintMark?.cells ?? []);
  const hintPattern = new Set(hintMark?.pattern ?? []);
  const pending = new Map((stroke?.cells ?? []).map((c) => [c, stroke!.v]));

  const cellAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-nk]') as HTMLElement | null;
    return el ? Number(el.dataset.nk) : null;
  };
  const onDown = (e: React.PointerEvent) => {
    if (readOnly) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null || p.clues[i] > 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const cur = st.cells[i];
    const v = e.button === 2 ? (cur === 2 ? 0 : 2) : nextOf(cur);
    drag.current = { v, cells: [i] };
    setStroke({ cells: [i], v });
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null || p.clues[i] > 0 || d.cells.includes(i)) return;
    d.cells.push(i);
    setStroke({ cells: d.cells.slice(), v: d.v });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setStroke(null);
    if (!d) return;
    const cells = d.cells.filter((c) => st.cells[c] !== d.v);
    if (cells.length) dispatch({ t: 'set', cells, v: d.v as NuriMove['v'] } satisfies NuriMove);
  };

  return (
    <div className="nk-board">
      <div className="nk-wrap" ref={wrapRef}>
        <div
          className="nk-grid"
          style={{ gridTemplateColumns: `repeat(${w}, ${cs}px)`, gridTemplateRows: `repeat(${h}, ${cs}px)`, fontSize: Math.max(12, Math.round(cs * 0.48)) }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          {Array.from({ length: w * h }, (_, i) => {
            const clue = p.clues[i];
            const v = pending.has(i) ? pending.get(i)! : st.cells[i];
            const cls = ['nk-cell'];
            if (clue) cls.push('clue');
            else if (v === 1) cls.push('sea');
            if (!readOnly && !clue) cls.push('live');
            if (pending.has(i)) cls.push('pending');
            if (hintPattern.has(i)) cls.push('hl-soft');
            if (hintCells.has(i)) cls.push('hl');
            const label = `${cellName(w, i)} ${clue ? `숫자 ${clue}` : v === 1 ? '칠함' : v === 2 ? '점' : '빈칸'}`;
            return (
              <div key={i} data-nk={i} className={cls.join(' ')} role="gridcell" aria-label={label}>
                {clue ? <span className="num">{clue}</span> : v === 2 ? <span className="nk-dot" /> : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="nk-bar">
        <span className="nk-meta">누르기: 칠하기 → 점 → 지우기 · 끌어서 여러 칸</span>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
    </div>
  );
}
