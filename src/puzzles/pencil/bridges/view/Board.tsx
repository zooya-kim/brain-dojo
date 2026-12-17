import { useRef, useState } from 'react';
import type { BoardProps } from '../../../registry';
import { Meta } from '../../../brain/common/view/parts';
import { geoOf } from '../logic';
import type { BridgesMove, BridgesPuzzle, BridgesState } from '../types';
import './bridges.css';

/** 칸 크기 (SVG 단위), 판 여백 */
const S = 40;
const M = 20;
const R = 15;

interface Drag {
  id: number;
  x0: number;
  y0: number;
  island: number;
  moved: boolean;
}

export default function BridgesBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as BridgesPuzzle;
  const st = state as BridgesState;
  const g = geoOf(p);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const stRef = useRef(st);
  stRef.current = st;
  const [sel, setSel] = useState(-1);

  const W = p.w * S;
  const H = p.h * S;
  const cx = (c: number) => c * S + S / 2;
  const cy = (r: number) => r * S + S / 2;

  const placed = g.need.map((_, i) => g.ip[i].reduce((s, q) => s + st.b[q], 0));

  const cycle = (q: number) => {
    const cur = stRef.current.b[q];
    const m: BridgesMove = { t: 'set', items: [{ p: q, v: (cur + 1) % 3 }] };
    dispatch(m);
  };
  const toGrid = (ev: React.PointerEvent): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    // viewBox 는 -M 에서 시작
    const x = ((ev.clientX - r.left) / r.width) * (W + 2 * M) - M;
    const y = ((ev.clientY - r.top) / r.height) * (H + 2 * M) - M;
    return [x / S - 0.5, y / S - 0.5]; // 칸 중심 기준 (열, 행)
  };
  /** 가장 가까운 섬 (0.75칸 안) */
  const islandAt = (u: number, v: number) => {
    let best = -1;
    let bd = 0.75;
    g.pos.forEach(([r, c], i) => {
      const d = Math.hypot(u - c, v - r);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  };
  /** 빈 곳을 눌렀을 때: 그 칸을 지나는 쌍 (가로·세로가 겹치면 누른 위치가 더 가까운 줄) */
  const gapAt = (u: number, v: number) => {
    const c = Math.round(u);
    const r = Math.round(v);
    if (r < 0 || c < 0 || r >= p.h || c >= p.w) return -1;
    const list = g.cellPairs[r * p.w + c];
    if (!list.length) return -1;
    if (list.length === 1) return list[0];
    const withBridge = list.filter((q) => stRef.current.b[q] > 0);
    if (withBridge.length === 1) return withBridge[0];
    const horiz = Math.abs(v - r) <= Math.abs(u - c);
    return list.find((q) => g.pairs[q].horiz === horiz) ?? list[0];
  };
  const pairToward = (i: number, du: number, dv: number) => {
    const horiz = Math.abs(du) >= Math.abs(dv);
    const sign = horiz ? Math.sign(du) : Math.sign(dv);
    return g.ip[i].find((q) => {
      const pp = g.pairs[q];
      if (pp.horiz !== horiz) return false;
      const j = pp.a === i ? pp.b : pp.a;
      const d = horiz ? g.pos[j][1] - g.pos[i][1] : g.pos[j][0] - g.pos[i][0];
      return Math.sign(d) === sign;
    }) ?? -1;
  };

  const onDown = (ev: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly || ev.button !== 0) return;
    const pt = toGrid(ev);
    if (!pt) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    drag.current = { id: ev.pointerId, x0: pt[0], y0: pt[1], island: islandAt(pt[0], pt[1]), moved: false };
  };
  const onMove = (ev: React.PointerEvent<SVGSVGElement>) => {
    const dr = drag.current;
    if (!dr || dr.id !== ev.pointerId) return;
    const pt = toGrid(ev);
    if (pt && Math.hypot(pt[0] - dr.x0, pt[1] - dr.y0) > 0.5) dr.moved = true;
  };
  const onUp = (ev: React.PointerEvent<SVGSVGElement>) => {
    const dr = drag.current;
    drag.current = null;
    if (!dr || dr.id !== ev.pointerId) return;
    const pt = toGrid(ev);
    if (!pt) return;
    if (dr.island >= 0 && dr.moved) {
      const q = pairToward(dr.island, pt[0] - dr.x0, pt[1] - dr.y0);
      if (q >= 0) cycle(q);
      setSel(-1);
      return;
    }
    if (dr.moved) return;
    if (dr.island >= 0) {
      // 섬 누르기: 고른 섬이 있고 이웃이면 그 사이 다리, 아니면 이 섬을 고른다
      if (sel >= 0 && sel !== dr.island) {
        const q = g.ip[sel].find((x) => g.pairs[x].a === dr.island || g.pairs[x].b === dr.island);
        if (q !== undefined) {
          cycle(q);
          setSel(-1);
          return;
        }
      }
      setSel(sel === dr.island ? -1 : dr.island);
      return;
    }
    const q = gapAt(pt[0], pt[1]);
    if (q >= 0) cycle(q);
    setSel(-1);
  };

  const hlCells = new Set(hintMark?.cells ?? []);
  const reason = new Set(hintMark?.pattern ?? []);
  const place = hintMark?.place ?? [];

  const bridgeLines = (q: number, n: number, cls: string, key: string) => {
    const pp = g.pairs[q];
    const [ra, ca] = g.pos[pp.a];
    const [rb, cb] = g.pos[pp.b];
    const x1 = cx(ca) + (pp.horiz ? R : 0);
    const y1 = cy(ra) + (pp.horiz ? 0 : R);
    const x2 = cx(cb) - (pp.horiz ? R : 0);
    const y2 = cy(rb) - (pp.horiz ? 0 : R);
    const offs = n === 2 ? [-4, 4] : [0];
    return (
      <g key={key} className={cls}>
        {offs.map((o) => (
          <line key={o} x1={x1 + (pp.horiz ? 0 : o)} y1={y1 + (pp.horiz ? o : 0)} x2={x2 + (pp.horiz ? 0 : o)} y2={y2 + (pp.horiz ? o : 0)} />
        ))}
      </g>
    );
  };
  const total = st.b.reduce((s, v) => s + v, 0);

  return (
    <div className="bp-board">
      <div className="bridges-wrap">
        <svg
          ref={svgRef}
          className={`bridges-svg${readOnly ? ' ro' : ''}`}
          viewBox={`${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`}
          style={{ maxWidth: p.w * 48 + 2 * M }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => (drag.current = null)}
          role="img"
          aria-label={`브릿지 ${p.w}×${p.h} 판, 섬 ${g.n}개`}
        >
          {/* 바탕 격자 점 (위치 가늠용) */}
          {Array.from({ length: p.w * p.h }, (_, k) => (
            <circle key={`g${k}`} className="bridges-grid" cx={cx(k % p.w)} cy={cy(Math.floor(k / p.w))} r={1} />
          ))}
          {[...reason].map((q) => bridgeLines(q, 1, 'bridges-reason', `r${q}`))}
          {st.b.map((n, q) => (n > 0 ? bridgeLines(q, n, 'bridges-bridge', `b${q}`) : null))}
          {place.map(({ cell: q, value }) => bridgeLines(q, value, 'bridges-place', `p${q}`))}
          {g.pos.map(([r, c], i) => {
            const done = placed[i] === g.need[i];
            const over = placed[i] > g.need[i];
            const cls = `bridges-island${done ? ' done' : ''}${over ? ' over' : ''}${sel === i ? ' sel' : ''}${hlCells.has(r * p.w + c) ? ' hl' : ''}`;
            return (
              <g key={`i${i}`} className={cls}>
                <circle cx={cx(c)} cy={cy(r)} r={R} />
                <text className="num" x={cx(c)} y={cy(r)}>{g.need[i]}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="bridges-bar">
        <Meta>
          <span className="num">다리 {total}개</span>
          {!readOnly && <> · 섬에서 이웃 쪽으로 끌거나 사이를 누르세요</>}
        </Meta>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
    </div>
  );
}
