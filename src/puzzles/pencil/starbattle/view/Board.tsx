import { useEffect, useMemo, useRef, useState } from 'react';
import type { BoardProps } from '../../../registry';
import { cellName, DOT, geoOf, STAR, UNK } from '../logic';
import type { SbMove, SbPuzzle, SbState } from '../types';
import './starbattle.css';

const STAR_PATH = 'M50 6 L62 38 L96 38 L68 58 L79 92 L50 71 L21 92 L32 58 L4 38 L38 38 Z';

function Star({ cls }: { cls: string }) {
  return (
    <svg className={`sb-star ${cls}`} viewBox="0 0 100 100" aria-hidden="true">
      <path d={STAR_PATH} />
    </svg>
  );
}

export default function StarBattleBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as SbPuzzle;
  const st = state as SbState;
  const { n, k } = p;
  const geo = geoOf(p);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [fitW, setFitW] = useState(340);
  const [stroke, setStroke] = useState<{ cells: number[]; v: number } | null>(null);
  const drag = useRef<{ start: number; v: number; moved: boolean; cells: number[] } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFitW(el.clientWidth));
    ro.observe(el);
    setFitW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const cs = Math.max(30, Math.min(52, Math.floor((fitW - 2) / n)));

  // 규칙 위반(붙은 별, 개수 초과)만 표시 — 정답과 비교하지 않는다
  const conflict = useMemo(() => {
    const bad = new Set<number>();
    for (let i = 0; i < n * n; i++) {
      if (st.cells[i] !== STAR) continue;
      for (const j of geo.nbrs[i]) if (st.cells[j] === STAR) { bad.add(i); bad.add(j); }
    }
    for (const u of geo.units) {
      const s = u.filter((c) => st.cells[c] === STAR);
      if (s.length > k) s.forEach((c) => bad.add(c));
    }
    return bad;
  }, [st.cells, geo, n, k]);

  const lines = useMemo(() => {
    const thick: string[] = [];
    const thin: string[] = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (c < n - 1) (p.regions[i] !== p.regions[i + 1] ? thick : thin).push(`M${c + 1} ${r}V${r + 1}`);
      if (r < n - 1) (p.regions[i] !== p.regions[i + n] ? thick : thin).push(`M${c} ${r + 1}H${c + 1}`);
    }
    return { thick: thick.join(''), thin: thin.join('') };
  }, [p.regions, n]);

  const unitCells = new Set<number>();
  for (const key of hintMark?.units ?? []) {
    const idx = Number(key.slice(1));
    const u = key[0] === 'r' ? idx : key[0] === 'c' ? n + idx : 2 * n + idx;
    for (const c of geo.units[u] ?? []) unitCells.add(c);
  }
  const focusCells = new Set<number>([...(hintMark?.cells ?? []), ...(hintMark?.pattern ?? [])]);
  const ghost = new Map((hintMark?.place ?? []).map((x) => [x.cell, x.value]));
  const pending = new Map((stroke?.cells ?? []).map((c) => [c, stroke!.v]));

  const cellAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-sb]') as HTMLElement | null;
    return el ? Number(el.dataset.sb) : null;
  };
  const eligible = (c: number, v: number) => st.cells[c] === (v === DOT ? UNK : DOT);

  const onDown = (e: React.PointerEvent) => {
    if (readOnly) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const right = e.button === 2;
    const v = st.cells[i] === DOT ? UNK : DOT;
    const cells = right && eligible(i, v) ? [i] : [];
    drag.current = { start: i, v, moved: right, cells };
    setStroke(right ? { cells, v } : null);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null || (i === d.start && !d.moved)) return;
    if (!d.moved) {
      d.moved = true;
      if (eligible(d.start, d.v)) d.cells.push(d.start);
    }
    if (!d.cells.includes(i) && eligible(i, d.v)) d.cells.push(i);
    setStroke({ cells: d.cells.slice(), v: d.v });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setStroke(null);
    if (!d) return;
    if (!d.moved) dispatch({ t: 'tap', i: d.start } satisfies SbMove);
    else if (d.cells.length) dispatch({ t: 'set', items: d.cells.map((i) => ({ i, v: d.v })) } satisfies SbMove);
  };

  const placed = st.cells.filter((v) => v === STAR).length;

  return (
    <div className="sb-board">
      <div className="sb-wrap" ref={wrapRef}>
        <div
          className="sb-grid"
          role="grid"
          aria-label={`스타 배틀 ${n}×${n}, 별 ${k}개씩`}
          style={{ gridTemplateColumns: `repeat(${n}, ${cs}px)`, gridTemplateRows: `repeat(${n}, ${cs}px)` }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          {st.cells.map((raw, i) => {
            const v = pending.has(i) ? pending.get(i)! : raw;
            const cls = ['sb-cell'];
            if (unitCells.has(i)) cls.push('unit-hl');
            if (focusCells.has(i)) cls.push('cell-hl');
            if (!readOnly) cls.push('live');
            const g = ghost.get(i);
            const label = `${cellName(n, i)} ${v === STAR ? '별' : v === DOT ? '점' : '빈칸'}`;
            return (
              <div key={i} data-sb={i} className={cls.join(' ')} role="gridcell" aria-label={label}>
                {v === STAR && <Star cls={conflict.has(i) ? 'bad' : ''} />}
                {v === DOT && <span className={`sb-dot${pending.has(i) ? ' pending' : ''}`} />}
                {v === UNK && g === STAR && <Star cls="ghost" />}
                {v === UNK && g === DOT && <span className="sb-dot ghost" />}
              </div>
            );
          })}
          <svg className="sb-lines" viewBox={`0 0 ${n} ${n}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={lines.thin} className="thin" />
            <path d={lines.thick} className="thick" />
            <rect x={0} y={0} width={n} height={n} className="thick" fill="none" />
          </svg>
        </div>
      </div>
      <div className="sb-bar">
        <span className="sb-meta">
          행·열·영역마다 별 <span className="num">{k}</span>개 · 놓은 별 <span className="num">{placed}/{n * k}</span>
        </span>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
    </div>
  );
}
