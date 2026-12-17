import { useEffect, useMemo, useState } from 'react';
import type { BoardProps } from '../../../registry';
import { conflicts } from '../kind';
import { bit, comboText, type Ctx, makeCtx, type Run, staticCombos } from '../logic';
import type { KakuroMove, KakuroPuzzle, KakuroState } from '../types';
import './kakuro.css';

/** 힌트 영역 이름 → 칸 ('run3' = 줄, 'area:1,2,3' = 영역) */
function unitCells(ctx: Ctx, name: string): number[] {
  if (name.startsWith('area:')) return name.slice(5).split(',').map(Number);
  const m = /^run(\d+)$/.exec(name);
  return m ? ctx.runs[Number(m[1])]?.cells ?? [] : [];
}

function runHelp(ctx: Ctx, values: number[], run: Run): string {
  const cs = staticCombos({ values, cand: [] }, run);
  const dir = run.dir === 'a' ? '가로' : '세로';
  const head = `${dir} ${run.sum} (${run.cells.length}칸)`;
  if (!cs.length) return `${head}: 맞는 조합 없음`;
  if (cs.length > 6) return `${head}: 조합 ${cs.length}가지`;
  return `${head}: ${cs.map(comboText).join(', ')}`;
}

export default function KakuroBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as KakuroPuzzle;
  const st = state as KakuroState;
  const ctx = useMemo(() => makeCtx(p), [p]);
  const { w, h } = p;
  const [sel, setSel] = useState<number | null>(() => ctx.whites[0] ?? null);
  const [noteMode, setNoteMode] = useState(false);
  const bad = useMemo(() => conflicts(p, st.values), [p, st.values]);
  const send = (m: KakuroMove) => !readOnly && dispatch(m);

  const input = (d: number, asNote = noteMode) => {
    if (sel === null || !ctx.white[sel]) return;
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
          let r = Math.floor((s ?? ctx.whites[0]) / w), c = (s ?? ctx.whites[0]) % w;
          for (let k = 0; k < w * h; k++) {
            r = (r + dr + h) % h;
            c = (c + dc + w) % w;
            if (ctx.white[r * w + c]) return r * w + c;
          }
          return s;
        });
      };
      if (e.key === 'ArrowUp') return move(-1, 0);
      if (e.key === 'ArrowDown') return move(1, 0);
      if (e.key === 'ArrowLeft') return move(0, -1);
      if (e.key === 'ArrowRight') return move(0, 1);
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

  const area = new Set<number>();
  for (const u of hintMark?.units ?? []) unitCells(ctx, u).forEach((c) => area.add(c));
  const focus = new Set(hintMark?.cells ?? []);
  const pattern = new Set(hintMark?.pattern ?? []);
  const elim = new Map<number, number>();
  for (const e of hintMark?.eliminate ?? []) elim.set(e.cell, (elim.get(e.cell) ?? 0) | bit(e.digit));
  const place = new Map<number, number>();
  for (const q of hintMark?.place ?? []) place.set(q.cell, q.value);
  const selected = readOnly || sel === null || !ctx.white[sel] ? null : sel;
  const selRuns = selected !== null ? ctx.runOf[selected].filter((id) => id >= 0).map((id) => ctx.runs[id]) : [];
  const peers = new Set(selRuns.flatMap((r) => r.cells));
  const selVal = selected !== null ? st.values[selected] : 0;

  return (
    <div className="kakuro-board">
      <div className="kakuro-scroll">
        <div
          className="kakuro-grid"
          role="grid"
          aria-label={`카쿠로 ${w}×${h} 판`}
          style={{ gridTemplateColumns: `repeat(${w}, 1fr)`, gridTemplateRows: `repeat(${h}, 1fr)`, width: `min(100%, ${w * 50}px)`, aspectRatio: `${w} / ${h}` }}
        >
          {p.cells.map((x, c) => {
            if (x !== 0) {
              const [down, across] = x;
              const has = down > 0 || across > 0;
              return (
                <div key={c} className={`kakuro-block${has ? ' clue' : ''}`} aria-label={has ? `단서 칸${across ? ` 가로 합 ${across}` : ''}${down ? ` 세로 합 ${down}` : ''}` : undefined}>
                  {across > 0 && <span className="kakuro-across num">{across}</span>}
                  {down > 0 && <span className="kakuro-down num">{down}</span>}
                </div>
              );
            }
            const v = st.values[c];
            const cls = ['kakuro-cell'];
            if (v) cls.push('user');
            if (selected !== null) {
              if (c === selected) cls.push('selected');
              else if (peers.has(c)) cls.push('peer');
              if (selVal && v === selVal && c !== selected && peers.has(c)) cls.push('same');
            }
            if (bad.has(c)) cls.push('conflict');
            if (area.has(c)) cls.push('hint-area');
            if (pattern.has(c)) cls.push('hint-pattern');
            if (focus.has(c)) cls.push('hint-focus');
            const cand = v ? 0 : st.notes[c] | (elim.get(c) ?? 0);
            return (
              <div
                key={c}
                role="gridcell"
                aria-label={`${Math.floor(c / w) + 1}행 ${(c % w) + 1}열 ${v || '빈칸'}`}
                className={cls.join(' ')}
                onPointerDown={readOnly ? undefined : (e) => { e.preventDefault(); setSel(c); }}
              >
                {v ? (
                  <span className="kakuro-val num">{v}</span>
                ) : place.has(c) ? (
                  <span className="kakuro-val ghost num">{place.get(c)}</span>
                ) : cand ? (
                  <span className="kakuro-notes num">
                    {Array.from({ length: 9 }, (_, i) => {
                      const d = i + 1;
                      const isElim = (elim.get(c) ?? 0) & bit(d);
                      return <i key={d} className={isElim ? 'elim' : cand & bit(d) && selVal === d ? 'hl' : undefined}>{cand & bit(d) ? d : ''}</i>;
                    })}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      {!readOnly && (
        <>
          <div className="kakuro-help num" aria-live="polite">
            {selRuns.length ? selRuns.map((r) => <div key={r.id}>{runHelp(ctx, st.values, r)}</div>) : <div>흰칸을 눌러 고르세요.</div>}
          </div>
          <div className="kakuro-tools">
            <button type="button" className={`tool${noteMode ? ' on' : ''}`} onClick={() => setNoteMode((m) => !m)} aria-pressed={noteMode}>
              메모 {noteMode ? '켬' : '끔'}
            </button>
            <button type="button" className="tool" onClick={() => input(0)}>지우기</button>
            <button type="button" className="tool" onClick={onUndo} disabled={!canUndo}>되돌리기</button>
          </div>
          <div className="kakuro-pad">
            {Array.from({ length: 9 }, (_, i) => i + 1).map((d) => (
              <button key={d} type="button" className="pad-key num" onClick={() => input(d)}>
                <span>{d}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
