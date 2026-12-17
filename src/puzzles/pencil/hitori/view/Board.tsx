import { useEffect, useRef, useState } from 'react';
import type { BoardProps } from '../../../registry';
import { cellName } from '../logic';
import type { HitoriMove, HitoriPuzzle, HitoriState } from '../types';
import './hitori.css';

/** 빈칸 → 칠하기 → 동그라미 → 빈칸 */
const nextOf = (v: number) => (v + 1) % 3;

export default function HitoriBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as HitoriPuzzle;
  const st = state as HitoriState;
  const w = p.n, h = p.n;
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
    const el = document.elementFromPoint(x, y)?.closest('[data-ht]') as HTMLElement | null;
    return el ? Number(el.dataset.ht) : null;
  };
  const onDown = (e: React.PointerEvent) => {
    if (readOnly) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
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
    if (i === null || d.cells.includes(i)) return;
    d.cells.push(i);
    setStroke({ cells: d.cells.slice(), v: d.v });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setStroke(null);
    if (!d) return;
    const cells = d.cells.filter((c) => st.cells[c] !== d.v);
    if (cells.length) dispatch({ t: 'set', cells, v: d.v as HitoriMove['v'] } satisfies HitoriMove);
  };

  return (
    <div className="ht-board">
      <div className="ht-wrap" ref={wrapRef}>
        <div
          className="ht-grid"
          style={{ gridTemplateColumns: `repeat(${w}, ${cs}px)`, gridTemplateRows: `repeat(${h}, ${cs}px)`, fontSize: Math.max(12, Math.round(cs * 0.48)) }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          {Array.from({ length: w * h }, (_, i) => {
            const v = pending.has(i) ? pending.get(i)! : st.cells[i];
            const cls = ['ht-cell'];
            if (v === 1) cls.push('shaded');
            else if (v === 2) cls.push('circled');
            if (!readOnly) cls.push('live');
            if (pending.has(i)) cls.push('pending');
            if (hintPattern.has(i)) cls.push('hl-soft');
            if (hintCells.has(i)) cls.push('hl');
            const label = `${cellName(w, i)} 숫자 ${p.grid[i]} ${v === 1 ? '칠함' : v === 2 ? '동그라미' : ''}`;
            return (
              <div key={i} data-ht={i} className={cls.join(' ')} role="gridcell" aria-label={label}>
                <span className="num">{p.grid[i]}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="ht-bar">
        <span className="ht-meta">누르기: 칠하기 → 동그라미 → 지우기 · 끌어서 여러 칸</span>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
    </div>
  );
}
