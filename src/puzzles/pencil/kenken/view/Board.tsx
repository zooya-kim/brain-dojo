import { useEffect, useMemo, useState } from 'react';
import type { BoardProps } from '../../../registry';
import { conflicts } from '../kind';
import { bit, cageLabel, colOf, makeCtx, rowOf } from '../logic';
import type { KenkenMove, KenkenPuzzle, KenkenState } from '../types';
import './kenken.css';

/** '3행' '2~3행' '4열' → 칸 목록 */
function unitCells(n: number, name: string): number[] {
  const m = /^(\d+)(?:~(\d+))?(행|열)$/.exec(name);
  if (!m) return [];
  const a = Number(m[1]) - 1, b = Number(m[2] ?? m[1]) - 1;
  const out: number[] = [];
  for (let x = a; x <= b; x++) for (let y = 0; y < n; y++) out.push(m[3] === '행' ? x * n + y : y * n + x);
  return out;
}

export default function KenkenBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as KenkenPuzzle;
  const st = state as KenkenState;
  const n = p.n, N = n * n;
  const ctx = useMemo(() => makeCtx(p), [p]);
  const givens = useMemo(() => new Set(p.cages.filter((c) => c.op === '=').map((c) => c.cells[0])), [p]);
  const labels = useMemo(() => {
    const m = new Map<number, string>();
    for (const cg of p.cages) m.set(Math.min(...cg.cells), cageLabel(cg));
    return m;
  }, [p]);
  const [sel, setSel] = useState<number | null>(() => {
    const i = st.values.findIndex((v, c) => !v && !givens.has(c));
    return i >= 0 ? i : 0;
  });
  const [noteMode, setNoteMode] = useState(false);
  const bad = useMemo(() => conflicts(n, st.values), [n, st.values]);
  const send = (m: KenkenMove) => !readOnly && dispatch(m);

  const input = (d: number, asNote = noteMode) => {
    if (sel === null || givens.has(sel)) return;
    if (d === 0) {
      if (st.values[sel]) send({ t: 'set', cell: sel, d: 0 });
      else if (st.notes[sel]) send({ t: 'setNotes', cell: sel, mask: 0 });
    } else if (asNote) send({ t: 'note', cell: sel, d });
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
          return ((rowOf(n, c) + dr + n) % n) * n + ((colOf(n, c) + dc + n) % n);
        });
      };
      if (e.key === 'ArrowUp') return move(-1, 0);
      if (e.key === 'ArrowDown') return move(1, 0);
      if (e.key === 'ArrowLeft') return move(0, -1);
      if (e.key === 'ArrowRight') return move(0, 1);
      if (e.key === 'n' || e.key === 'N') return setNoteMode((m) => !m);
      const digit = /^Digit([0-9])$/.exec(e.code)?.[1] ?? /^Numpad([0-9])$/.exec(e.code)?.[1];
      if (digit !== undefined && Number(digit) <= n) {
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

  const area = new Set<number>();
  for (const u of hintMark?.units ?? []) unitCells(n, u).forEach((c) => area.add(c));
  const focus = new Set(hintMark?.cells ?? []);
  const pattern = new Set(hintMark?.pattern ?? []);
  const elim = new Map<number, number>();
  for (const e of hintMark?.eliminate ?? []) elim.set(e.cell, (elim.get(e.cell) ?? 0) | bit(e.digit));
  const place = new Map<number, number>();
  for (const q of hintMark?.place ?? []) place.set(q.cell, q.value);
  const selected = readOnly ? null : sel;
  const selVal = selected !== null ? st.values[selected] : 0;
  const counts = new Array(n + 1).fill(0);
  st.values.forEach((v) => counts[v]++);
  const noteCols = n <= 4 ? 2 : 3;

  return (
    <div className="kenken-board">
      <div
        className="kenken-grid"
        role="grid"
        aria-label={`켄켄 ${n}×${n} 판`}
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${n}, 1fr)`, width: `min(100%, ${n * 64}px)` }}
      >
        {Array.from({ length: N }, (_, c) => {
          const v = st.values[c];
          const r = rowOf(n, c), k = colOf(n, c);
          const cls = ['kenken-cell'];
          if (k < n - 1 && ctx.cageOf[c + 1] !== ctx.cageOf[c]) cls.push('kenken-br');
          if (r < n - 1 && ctx.cageOf[c + n] !== ctx.cageOf[c]) cls.push('kenken-bb');
          if (k === n - 1) cls.push('kenken-lc');
          if (r === n - 1) cls.push('kenken-lr');
          if (givens.has(c)) cls.push('given');
          else if (v) cls.push('user');
          if (selected !== null) {
            if (c === selected) cls.push('selected');
            else if (rowOf(n, c) === rowOf(n, selected) || colOf(n, c) === colOf(n, selected)) cls.push('peer');
            if (selVal && v === selVal && c !== selected) cls.push('same');
          }
          if (bad.has(c)) cls.push('conflict');
          if (area.has(c)) cls.push('hint-area');
          if (pattern.has(c)) cls.push('hint-pattern');
          if (focus.has(c)) cls.push('hint-focus');
          const cand = v ? 0 : st.notes[c] | (elim.get(c) ?? 0);
          const label = labels.get(c);
          return (
            <div
              key={c}
              role="gridcell"
              aria-label={`${r + 1}행 ${k + 1}열${label ? ` 케이지 ${label}` : ''} ${v || '빈칸'}`}
              className={cls.join(' ')}
              onPointerDown={readOnly ? undefined : (e) => { e.preventDefault(); setSel(c); }}
            >
              {label && <span className="kenken-clue num">{label}</span>}
              {v ? (
                <span className="kenken-val num">{v}</span>
              ) : place.has(c) ? (
                <span className="kenken-val ghost num">{place.get(c)}</span>
              ) : cand ? (
                <span className="kenken-notes num" style={{ gridTemplateColumns: `repeat(${noteCols}, 1fr)` }}>
                  {Array.from({ length: n }, (_, i) => {
                    const d = i + 1;
                    const has = cand & bit(d);
                    const isElim = (elim.get(c) ?? 0) & bit(d);
                    return <i key={d} className={isElim ? 'elim' : has && selVal === d ? 'hl' : undefined}>{has ? d : ''}</i>;
                  })}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {!readOnly && (
        <>
          <div className="kenken-tools">
            <button type="button" className={`tool${noteMode ? ' on' : ''}`} onClick={() => setNoteMode((m) => !m)} aria-pressed={noteMode}>
              메모 {noteMode ? '켬' : '끔'}
            </button>
            <button type="button" className="tool" onClick={() => input(0)}>지우기</button>
            <button type="button" className="tool" onClick={onUndo} disabled={!canUndo}>되돌리기</button>
          </div>
          <div className="kenken-pad" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
            {Array.from({ length: n }, (_, i) => i + 1).map((d) => (
              <button key={d} type="button" className="pad-key num" onClick={() => input(d)} disabled={counts[d] >= n && !noteMode}>
                <span>{d}</span>
                <small>{n - counts[d] > 0 ? n - counts[d] : ''}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
