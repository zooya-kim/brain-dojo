import { useEffect, useMemo, useRef, useState } from 'react';
import type { BoardProps } from '../../../registry';
import { cellName, geoOf, GRASS, TENT, UNK } from '../logic';
import type { TnMove, TnPuzzle, TnState } from '../types';
import './tents.css';

function TreeGlyph() {
  return (
    <svg className="tn-glyph tn-tree" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="38" r="22" />
      <path d="M50 60V86M38 86H62M50 70L41 62M50 66L59 58" />
    </svg>
  );
}

function TentGlyph({ cls }: { cls: string }) {
  return (
    <svg className={`tn-glyph tn-tent ${cls}`} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 16L86 82H14Z" />
      <path d="M50 16L60 34M50 16L40 34M41 82L50 58L59 82" />
    </svg>
  );
}

export default function TentsBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as TnPuzzle;
  const st = state as TnState;
  const { n } = p;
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
  // 숫자 칸(행 숫자 폭 ≈ 0.7칸)까지 화면 폭에 맞춘다. 15×15 는 375px 폭에서 약 21px
  const cs = Math.max(20, Math.min(48, Math.floor((fitW - 4) / (n + 0.7))));
  const clueW = Math.max(14, Math.round(cs * 0.7));

  const counts = useMemo(() => {
    const rows = new Array(n).fill(0);
    const cols = new Array(n).fill(0);
    st.cells.forEach((v, i) => { if (v === TENT) { rows[Math.floor(i / n)]++; cols[i % n]++; } });
    return { rows, cols };
  }, [st.cells, n]);

  // 규칙 위반(붙은 텐트)만 표시 — 정답과 비교하지 않는다
  const conflict = useMemo(() => {
    const bad = new Set<number>();
    for (let i = 0; i < n * n; i++) {
      if (st.cells[i] !== TENT) continue;
      for (const j of geo.nbrs[i]) if (st.cells[j] === TENT) { bad.add(i); bad.add(j); }
    }
    return bad;
  }, [st.cells, geo, n]);

  const gridPath = useMemo(() => {
    let d = '';
    for (let k = 1; k < n; k++) d += `M${k} 0V${n}M0 ${k}H${n}`;
    return d;
  }, [n]);

  const hlUnits = new Set(hintMark?.units ?? []);
  const unitCells = new Set<number>();
  for (const key of hlUnits) {
    const idx = Number(key.slice(1));
    const u = key[0] === 'r' ? idx : n + idx;
    for (const c of geo.units[u] ?? []) unitCells.add(c);
  }
  const focusCells = new Set<number>([...(hintMark?.cells ?? []), ...(hintMark?.pattern ?? [])]);
  const ghost = new Map((hintMark?.place ?? []).map((x) => [x.cell, x.value]));
  const pending = new Map((stroke?.cells ?? []).map((c) => [c, stroke!.v]));

  const cellAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-tn]') as HTMLElement | null;
    return el ? Number(el.dataset.tn) : null;
  };
  const eligible = (c: number, v: number) => !geo.isTree[c] && st.cells[c] === (v === GRASS ? UNK : GRASS);

  const onDown = (e: React.PointerEvent) => {
    if (readOnly) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const right = e.button === 2;
    const v = st.cells[i] === GRASS ? UNK : GRASS;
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
    if (!d.moved) dispatch({ t: 'tap', i: d.start } satisfies TnMove);
    else if (d.cells.length) dispatch({ t: 'set', items: d.cells.map((i) => ({ i, v: d.v })) } satisfies TnMove);
  };

  const clueCls = (have: number, want: number, key: string) =>
    `tn-clue num${have === want ? ' done' : have > want ? ' over' : ''}${hlUnits.has(key) ? ' hint' : ''}`;
  const placed = st.cells.filter((v) => v === TENT).length;

  return (
    <div className="tn-board">
      <div className="tn-wrap" ref={wrapRef}>
        <div className="tn-frame" style={{ gridTemplateColumns: `${clueW}px ${cs * n}px`, fontSize: Math.max(11, Math.min(16, cs * 0.5)) }}>
          <div />
          <div className="tn-cols" style={{ gridTemplateColumns: `repeat(${n}, ${cs}px)` }}>
            {p.cols.map((v, c) => <span key={c} className={clueCls(counts.cols[c], v, `c${c}`)}>{v}</span>)}
          </div>
          <div className="tn-rows" style={{ gridTemplateRows: `repeat(${n}, ${cs}px)` }}>
            {p.rows.map((v, r) => <span key={r} className={clueCls(counts.rows[r], v, `r${r}`)}>{v}</span>)}
          </div>
          <div
            className="tn-grid"
            role="grid"
            aria-label={`텐트 ${n}×${n}, 나무 ${p.trees.length}그루`}
            style={{ gridTemplateColumns: `repeat(${n}, ${cs}px)`, gridTemplateRows: `repeat(${n}, ${cs}px)` }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            {st.cells.map((raw, i) => {
              const tree = geo.isTree[i];
              const v = pending.has(i) ? pending.get(i)! : raw;
              const cls = ['tn-cell'];
              if (unitCells.has(i)) cls.push('unit-hl');
              if (focusCells.has(i)) cls.push('cell-hl');
              if (!readOnly && !tree) cls.push('live');
              const g = ghost.get(i);
              const label = `${cellName(n, i)} ${tree ? '나무' : v === TENT ? '텐트' : v === GRASS ? '풀밭' : '빈칸'}`;
              return (
                <div key={i} data-tn={i} className={cls.join(' ')} role="gridcell" aria-label={label}>
                  {tree && <TreeGlyph />}
                  {!tree && v === TENT && <TentGlyph cls={conflict.has(i) ? 'bad' : ''} />}
                  {!tree && v === GRASS && <span className={`tn-grass${pending.has(i) ? ' pending' : ''}`} />}
                  {!tree && v === UNK && g === TENT && <TentGlyph cls="ghost" />}
                  {!tree && v === UNK && g === GRASS && <span className="tn-grass ghost" />}
                </div>
              );
            })}
            <svg className="tn-lines" viewBox={`0 0 ${n} ${n}`} preserveAspectRatio="none" aria-hidden="true">
              <path d={gridPath} className="thin" />
              <rect x={0} y={0} width={n} height={n} className="outer" />
            </svg>
          </div>
        </div>
      </div>
      <div className="tn-bar">
        <span className="tn-meta">
          놓은 텐트 <span className="num">{placed}/{p.trees.length}</span>
        </span>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
    </div>
  );
}
