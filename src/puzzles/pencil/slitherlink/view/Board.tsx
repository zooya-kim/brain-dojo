import { useRef } from 'react';
import type { BoardProps } from '../../../registry';
import { Meta } from '../../../brain/common/view/parts';
import { geoOf, isHoriz, parseClues } from '../geo';
import type { EdgeMark, SlitherMove, SlitherPuzzle, SlitherState } from '../types';
import './slitherlink.css';

/** 칸 한 변 길이 (SVG 단위) 와 판 둘레 여백 */
const S = 40;
const M = 14;

interface Drag {
  id: number;
  x0: number;
  y0: number;
  dot: number;
  moved: boolean;
  paint: EdgeMark | null;
}

export default function SlitherlinkBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as SlitherPuzzle;
  const st = state as SlitherState;
  const g = geoOf(p.w, p.h);
  const clues = parseClues(p);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const stRef = useRef(st);
  stRef.current = st;

  const W = p.w * S + 2 * M;
  const H = p.h * S + 2 * M;
  const dotXY = (d: number): [number, number] => [M + (d % (p.w + 1)) * S, M + Math.floor(d / (p.w + 1)) * S];

  const set = (e: number, v: EdgeMark) => {
    if (stRef.current.e[e] === v) return;
    const m: SlitherMove = { t: 'set', items: [{ e, v }] };
    dispatch(m);
  };

  /** 화면 좌표 → 판 좌표(칸 단위) */
  const toGrid = (ev: React.PointerEvent | React.MouseEvent): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * W - M;
    const y = ((ev.clientY - r.top) / r.height) * H - M;
    return [x / S, y / S];
  };
  /** 가장 가까운 변 (점 둘레가 아니라 변 둘레 마름모 전체가 그 변의 누름 영역) */
  const nearestEdge = (u: number, v: number): number => {
    const cu = Math.min(Math.max(u, 0), p.w);
    const cv = Math.min(Math.max(v, 0), p.h);
    if (u < -0.6 || v < -0.6 || u > p.w + 0.6 || v > p.h + 0.6) return -1;
    const hr = Math.round(cv);
    const hc = Math.min(Math.floor(cu), p.w - 1);
    const vc = Math.round(cu);
    const vr = Math.min(Math.floor(cv), p.h - 1);
    const dh = Math.abs(cv - hr);
    const dv = Math.abs(cu - vc);
    return dh <= dv ? hr * p.w + hc : g.nh + vr * (p.w + 1) + vc;
  };
  const nearestDot = (u: number, v: number) => {
    const r = Math.min(Math.max(Math.round(v), 0), p.h);
    const c = Math.min(Math.max(Math.round(u), 0), p.w);
    return { d: r * (p.w + 1) + c, dist: Math.hypot(u - c, v - r) };
  };

  const onDown = (ev: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly || ev.button === 2) return;
    const pt = toGrid(ev);
    if (!pt) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    drag.current = { id: ev.pointerId, x0: pt[0], y0: pt[1], dot: nearestDot(pt[0], pt[1]).d, moved: false, paint: null };
  };
  const onMove = (ev: React.PointerEvent<SVGSVGElement>) => {
    const dr = drag.current;
    if (!dr || dr.id !== ev.pointerId) return;
    const pt = toGrid(ev);
    if (!pt) return;
    if (!dr.moved && Math.hypot(pt[0] - dr.x0, pt[1] - dr.y0) < 0.45) return;
    dr.moved = true;
    const nd = nearestDot(pt[0], pt[1]);
    if (nd.d === dr.dot || nd.dist > 0.38) return;
    // 같은 줄 위라면 사이 변을 모두 칠한다 (빠르게 끌 때)
    const [r0, c0] = [Math.floor(dr.dot / (p.w + 1)), dr.dot % (p.w + 1)];
    const [r1, c1] = [Math.floor(nd.d / (p.w + 1)), nd.d % (p.w + 1)];
    if (r0 !== r1 && c0 !== c1) {
      dr.dot = nd.d;
      return;
    }
    const steps = Math.abs(r1 - r0) + Math.abs(c1 - c0);
    const dr_ = Math.sign(r1 - r0);
    const dc = Math.sign(c1 - c0);
    let cur = dr.dot;
    for (let k = 0; k < steps; k++) {
      const next = cur + dr_ * (p.w + 1) + dc;
      const e = g.edgeBetween(cur, next);
      if (e >= 0) {
        if (dr.paint === null) dr.paint = stRef.current.e[e] === 1 ? 0 : 1;
        set(e, dr.paint);
      }
      cur = next;
    }
    dr.dot = nd.d;
  };
  const onUp = (ev: React.PointerEvent<SVGSVGElement>) => {
    const dr = drag.current;
    if (!dr || dr.id !== ev.pointerId) return;
    drag.current = null;
    if (dr.moved) return;
    const e = nearestEdge(dr.x0, dr.y0);
    if (e < 0) return;
    const cur = stRef.current.e[e];
    set(e, ((cur + 1) % 3) as EdgeMark);
  };
  const onContext = (ev: React.MouseEvent<SVGSVGElement>) => {
    ev.preventDefault();
    if (readOnly) return;
    const pt = toGrid(ev);
    if (!pt) return;
    const e = nearestEdge(pt[0], pt[1]);
    if (e < 0) return;
    set(e, stRef.current.e[e] === 2 ? 0 : 2);
  };

  // 힌트 표시
  const hlCells = new Set(hintMark?.cells ?? []);
  const hlDots = new Set((hintMark?.units ?? []).filter((u) => u.startsWith('d')).map((u) => Number(u.slice(1))));
  const hlEdges = new Set(hintMark?.pattern ?? []);
  const place = hintMark?.place ?? [];

  const lineCount = (x: number) => g.cellEdges[x].filter((e) => st.e[e] === 1).length;
  const edgeLine = (e: number) => {
    const [a, b] = g.edgeDots[e];
    const [x1, y1] = dotXY(a);
    const [x2, y2] = dotXY(b);
    return { x1, y1, x2, y2 };
  };
  const cross = (e: number, cls: string, key: string) => {
    const { x1, y1, x2, y2 } = edgeLine(e);
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const k = 4.5;
    return (
      <g key={key} className={cls}>
        <line x1={cx - k} y1={cy - k} x2={cx + k} y2={cy + k} />
        <line x1={cx - k} y1={cy + k} x2={cx + k} y2={cy - k} />
      </g>
    );
  };
  const lines = st.e.filter((v) => v === 1).length;

  return (
    <div className="bp-board">
      <div className="slitherlink-wrap">
        <svg
          ref={svgRef}
          className={`slitherlink-svg${readOnly ? ' ro' : ''}`}
          viewBox={`0 0 ${W} ${H}`}
          style={{ maxWidth: p.w * 46 + 2 * M }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => (drag.current = null)}
          onContextMenu={onContext}
          role="img"
          aria-label={`슬리더링크 ${p.w}×${p.h} 판`}
        >
          {/* 힌트 칸 */}
          {[...hlCells].map((x) => (
            <rect key={`h${x}`} className="slitherlink-hl" x={M + (x % p.w) * S + 1} y={M + Math.floor(x / p.w) * S + 1} width={S - 2} height={S - 2} />
          ))}
          {/* 단서 */}
          {clues.map((n, x) => {
            if (n < 0) return null;
            const used = lineCount(x);
            const cls = used > n ? ' over' : used === n ? ' done' : '';
            return (
              <text key={`c${x}`} className={`slitherlink-clue num${cls}`} x={M + (x % p.w) * S + S / 2} y={M + Math.floor(x / p.w) * S + S / 2}>
                {n}
              </text>
            );
          })}
          {/* 근거 변 */}
          {[...hlEdges].map((e) => <line key={`p${e}`} className="slitherlink-reason" {...edgeLine(e)} />)}
          {/* 선과 × */}
          {st.e.map((v, e) => {
            if (v === 1) return <line key={`e${e}`} className={`slitherlink-line${isHoriz(g, e) ? ' h' : ' v'}`} {...edgeLine(e)} />;
            if (v === 2) return cross(e, 'slitherlink-x', `e${e}`);
            return null;
          })}
          {/* 힌트로 정해질 변 */}
          {place.map(({ cell: e, value }) =>
            value === 1 ? <line key={`q${e}`} className="slitherlink-place" {...edgeLine(e)} /> : cross(e, 'slitherlink-place-x', `q${e}`),
          )}
          {/* 점 */}
          {Array.from({ length: g.nd }, (_, d) => {
            const [x, y] = dotXY(d);
            return <circle key={`d${d}`} className={`slitherlink-dot${hlDots.has(d) ? ' hl' : ''}`} cx={x} cy={y} r={hlDots.has(d) ? 4.5 : 2.4} />;
          })}
        </svg>
      </div>
      <div className="slitherlink-bar">
        <Meta>
          <span className="num">선 {lines}개</span>
          {!readOnly && <> · 누르기: 선 → × → 빈 변, 끌기: 선 잇기</>}
        </Meta>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
    </div>
  );
}
