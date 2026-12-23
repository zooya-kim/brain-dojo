import { useEffect, useMemo, useRef, useState } from 'react';
import type { BoardProps } from '../../registry';
import { lineDone, type NonogramMove, type NonogramState } from '../model';
import type { NonogramPuzzle } from '../types';

const ZOOMS = [0.6, 0.8, 1, 1.25, 1.5, 2];

export default function NonogramBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as NonogramPuzzle;
  const st = state as NonogramState;
  const { width: w, height: h } = p;
  const color = p.palette.length > 1;
  const [mode, setMode] = useState<'fill' | 'x'>('fill');
  const [ink, setInk] = useState(1);
  const [zoomIdx, setZoomIdx] = useState(2);
  const [fitW, setFitW] = useState(360);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [stroke, setStroke] = useState<{ cells: number[]; v: number } | null>(null);
  const drag = useRef<{ start: number; v: number; from: number; axis: 'r' | 'c' | null; cells: number[] } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFitW(el.clientWidth));
    ro.observe(el);
    setFitW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || drag.current) return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        onUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [readOnly, onUndo]);

  // 가정해 보기: 시작한 뒤 바뀐 칸
  const base = readOnly ? undefined : st.base;
  const tried = base ? st.cells.filter((v, i) => v !== base[i]).length : 0;
  const trial = (what: 'start' | 'revert' | 'keep') => dispatch({ t: 'trial', do: what } satisfies NonogramMove);

  const maxRowClues = Math.max(1, ...p.rows.map((r) => r.length));
  const maxColClues = Math.max(1, ...p.cols.map((c) => c.length));
  // 화면 폭에 맞춘 기본 칸 크기 (확대 1배 기준), 터치를 위해 최소 22px
  const fit = Math.max(22, Math.min(34, Math.floor((fitW - 8) / (w + maxRowClues * 0.62))));
  const cs = Math.round(fit * ZOOMS[zoomIdx]);

  const done = useMemo(() => {
    const out = new Set<number>();
    for (let l = 0; l < w + h; l++) if (lineDone(p, st.cells, l)) out.add(l);
    return out;
  }, [p, st.cells, w, h]);

  const hintLines = new Set(hintMark?.units ?? []);
  const hintCells = new Set(hintMark?.cells ?? []);
  const hintPlace = new Map((hintMark?.place ?? []).map((x) => [x.cell, x.value]));
  const pending = new Map<number, number>((stroke?.cells ?? []).map((c) => [c, stroke!.v]));

  const cellAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-i]') as HTMLElement | null;
    return el ? Number(el.dataset.i) : null;
  };

  const line = (a: number, b: number, axis: 'r' | 'c'): number[] => {
    const ar = Math.floor(a / w), ac = a % w, br = Math.floor(b / w), bc = b % w;
    const out: number[] = [];
    if (axis === 'r') for (let c = Math.min(ac, bc); c <= Math.max(ac, bc); c++) out.push(ar * w + c);
    else for (let r = Math.min(ar, br); r <= Math.max(ar, br); r++) out.push(r * w + ac);
    return out;
  };

  const onDown = (e: React.PointerEvent) => {
    if (readOnly) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const asX = mode === 'x' || e.button === 2;
    const cur = st.cells[i];
    const v = asX ? (cur === -1 ? 0 : -1) : cur === ink ? 0 : ink;
    drag.current = { start: i, v, from: cur, axis: null, cells: [i] };
    setStroke({ cells: [i], v });
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
    if (!d.axis && i !== d.start) d.axis = Math.floor(i / w) === Math.floor(d.start / w) ? 'r' : 'c';
    if (!d.axis) return;
    // 같은 상태였던 칸만 바꾼다 (칠한 칸 위로 X 드래그가 덮어쓰지 않게)
    const cells = line(d.start, i, d.axis).filter((c) => c === d.start || st.cells[c] === d.from);
    d.cells = cells;
    setStroke({ cells, v: d.v });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    setStroke(null);
    if (!d) return;
    const cells = d.cells.filter((c) => st.cells[c] !== d.v);
    if (cells.length) dispatch({ t: 'paint', cells, v: d.v } satisfies NonogramMove);
  };

  const fillColor = (v: number) => (color ? p.palette[v - 1] : 'var(--ink)');

  return (
    <div className="nng-board">
      {!readOnly && (
        <div className="nng-tools">
          <div className="seg" role="group" aria-label="표시 모드">
            <button className={mode === 'fill' ? 'on' : ''} onClick={() => setMode('fill')} aria-pressed={mode === 'fill'}>
              <span className="swatch" style={{ background: fillColor(ink) }} /> 칠하기
            </button>
            <button className={mode === 'x' ? 'on' : ''} onClick={() => setMode('x')} aria-pressed={mode === 'x'}>X 표시</button>
          </div>
          {color && (
            <div className="seg" role="group" aria-label="색 고르기">
              {p.palette.map((c, k) => (
                <button key={c} className={ink === k + 1 && mode === 'fill' ? 'on' : ''} onClick={() => { setInk(k + 1); setMode('fill'); }} aria-label={`${k + 1}번 색`}>
                  <span className="swatch" style={{ background: c }} />
                </button>
              ))}
            </div>
          )}
          <div className="seg" role="group" aria-label="확대">
            <button onClick={() => setZoomIdx((z) => Math.max(0, z - 1))} disabled={zoomIdx === 0} aria-label="축소">－</button>
            <button onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIdx === ZOOMS.length - 1} aria-label="확대">＋</button>
          </div>
          <button className="tool" onClick={onUndo} disabled={!canUndo}>되돌리기</button>
          {!base && <button className="tool" onClick={() => trial('start')}>가정해 보기</button>}
        </div>
      )}
      {base && (
        <div className="nng-trial">
          <span role="status">가정하는 중 · {tried}칸 바뀜</span>
          <button className="btn small" onClick={() => trial('revert')}>가정 전으로 돌아가기</button>
          <button className="btn small ghost" onClick={() => trial('keep')}>이대로 남기기</button>
        </div>
      )}
      <div className="nng-wrap" ref={wrapRef}>
        <div className="nng-scroll">
          <div
            className="nng-grid"
            style={{
              gridTemplateColumns: `auto repeat(${w}, ${cs}px)`,
              gridTemplateRows: `auto repeat(${h}, ${cs}px)`,
              fontSize: Math.max(10, Math.min(15, cs * 0.5)),
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="nng-corner" />
            {p.cols.map((clue, c) => (
              <div
                key={`c${c}`}
                className={`nng-clue col num${done.has(h + c) ? ' done' : ''}${hintLines.has(`c${c}`) ? ' hint' : ''}${c % 5 === 4 && c !== w - 1 ? ' br' : ''}`}
                style={{ minHeight: maxColClues * Math.max(13, cs * 0.6) }}
              >
                {clue.length === 0 ? <span>0</span> : clue.map(([n, k], j) => <span key={j} style={color ? { color: p.palette[k - 1] } : undefined}>{n}</span>)}
              </div>
            ))}
            {Array.from({ length: h }, (_, r) => [
              <div key={`r${r}`} className={`nng-clue row num${done.has(r) ? ' done' : ''}${hintLines.has(`r${r}`) ? ' hint' : ''}${r % 5 === 4 && r !== h - 1 ? ' bb' : ''}`}>
                {p.rows[r].length === 0 ? <span>0</span> : p.rows[r].map(([n, k], j) => <span key={j} style={color ? { color: p.palette[k - 1] } : undefined}>{n}</span>)}
              </div>,
              ...Array.from({ length: w }, (_, c) => {
                const i = r * w + c;
                const v = pending.has(i) ? pending.get(i)! : st.cells[i];
                const cls = ['nng-cell'];
                if (c % 5 === 4 && c !== w - 1) cls.push('br');
                if (r % 5 === 4 && r !== h - 1) cls.push('bb');
                if (hintLines.has(`r${r}`) || hintLines.has(`c${c}`)) cls.push('hint-line');
                if (hintCells.has(i)) cls.push('hint-cell');
                if (pending.has(i)) cls.push('pending');
                const isTrial = !!base && v !== 0 && v !== base[i];
                if (isTrial) cls.push('trial');
                const ghost = hintPlace.get(i);
                return (
                  <div
                    key={i}
                    data-i={i}
                    className={cls.join(' ')}
                    style={v > 0 ? { background: isTrial && !color ? 'var(--accent)' : fillColor(v) } : undefined}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                  >
                    {v === -1 && !readOnly ? <span className="x">✕</span> : null}
                    {isTrial && color && v > 0 ? <span className="trial-dot" /> : null}
                    {v === 0 && ghost !== undefined ? (
                      <span className="ghost" style={ghost > 0 ? { background: fillColor(ghost) } : undefined}>{ghost < 0 ? '✕' : ''}</span>
                    ) : null}
                  </div>
                );
              }),
            ])}
          </div>
        </div>
      </div>
    </div>
  );
}
