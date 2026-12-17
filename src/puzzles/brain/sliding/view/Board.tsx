import { useEffect, useMemo, useRef } from 'react';
import type { BoardProps } from '../../../registry';
import { Meta } from '../../common/view/parts';
import { arrowOf, moveTile } from '../logic';
import type { SlidingPuzzle, SlidingState } from '../types';
import './sliding.css';

export default function SlidingBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as SlidingPuzzle;
  const st = state as SlidingState;
  const { size } = p;
  const blank = st.tiles.indexOf(0);
  const hl = new Set(hintMark?.cells ?? []);
  const focus = hintMark?.cells?.length === 1 ? hintMark.cells[0] : -1;

  // 방향키: 화살표 방향으로 타일이 움직인다
  const ref = useRef({ blank, readOnly, dispatch, size });
  ref.current = { blank, readOnly, dispatch, size };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { blank: b, readOnly: ro, dispatch: d, size: n } = ref.current;
      if (ro || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const r = Math.floor(b / n), c = b % n;
      let cell = -1;
      if (e.key === 'ArrowUp' && r < n - 1) cell = b + n;
      else if (e.key === 'ArrowDown' && r > 0) cell = b - n;
      else if (e.key === 'ArrowLeft' && c < n - 1) cell = b + 1;
      else if (e.key === 'ArrowRight' && c > 0) cell = b - 1;
      else return;
      e.preventDefault();
      if (cell >= 0) d({ t: 'tap', cell });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const plan = useMemo(() => {
    if (!readOnly) return '';
    let t = p.tiles.slice();
    const out: string[] = [];
    for (const tile of rec.solution as number[]) {
      out.push(`${tile}${arrowOf(t, size, tile)}`);
      t = moveTile(t, size, tile) ?? t;
    }
    return out.join(' ');
  }, [readOnly, p.tiles, rec.solution, size]);

  const pct = 100 / size;
  const br = Math.floor(blank / size), bc = blank % size;
  return (
    <div className="bp-board">
      <div className="sliding-wrap">
        <div className={`sliding-grid s${size}`} role="grid" aria-label={`${size}×${size} 슬라이딩 퍼즐`}>
          {st.tiles.map((tile, i) => {
            if (!tile) return null;
            const r = Math.floor(i / size), c = i % size;
            const movable = !readOnly && (r === br || c === bc);
            const home = tile === i + 1;
            const cls = `sliding-tile${home ? ' home' : ''}${hl.has(i) ? (i === focus ? ' hint-focus' : ' hint-area') : ''}`;
            return (
              <button
                key={tile}
                type="button"
                className={cls}
                style={{ width: `${pct}%`, height: `${pct}%`, transform: `translate(${c * 100}%, ${r * 100}%)` }}
                onClick={() => movable && dispatch({ t: 'tap', cell: i })}
                disabled={readOnly}
                aria-label={`${tile}번 타일`}
              >
                <span className="num">{tile}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="sliding-bar">
        <Meta>
          <span className="num">이동 {st.moves}</span> · <span className="num">최적 {p.optimal}</span>
        </Meta>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
      {readOnly && (
        <div className="sliding-plan">
          <Meta>최적 풀이 {p.optimal}수 (타일 번호와 움직인 방향)</Meta>
          <p className="num">{plan}</p>
        </div>
      )}
    </div>
  );
}
