/** 공간 지각 그림 조각: 무늬, 전개도, 무늬 정육면체, 쌓기나무, 3면도 */
import { FACE_PTS, faceMatrix, proj, type V3 } from '../cube';
import { GLYPHS, mul2, rotPow, type Mat2 } from '../glyphs';
import type { Cell3, CubeView, NetFace } from '../types';

/** 무늬 (−50..50 좌표). transform 으로 크기·방향을 준다 */
export function GlyphG({ id, transform }: { id: string; transform?: string }) {
  const g = GLYPHS[id];
  if (!g) return null;
  return (
    <g className="sp-glyph" transform={transform}>
      {g.segs.map(([a, b, c, d], i) => <line key={i} x1={a} y1={b} x2={c} y2={d} vectorEffect="non-scaling-stroke" />)}
      {(g.rings ?? []).map(([x, y, r], i) => <circle key={`r${i}`} cx={x} cy={y} r={r} className="ring" vectorEffect="non-scaling-stroke" />)}
      {(g.dots ?? []).map(([x, y, r], i) => <circle key={`d${i}`} cx={x} cy={y} r={r} className="dot" />)}
    </g>
  );
}

/** 보기 안의 작은 무늬 하나 */
export function GlyphIcon({ id, size = 44 }: { id: string; size?: number }) {
  return (
    <svg viewBox="-50 -50 100 100" width={size} height={size} aria-hidden="true">
      <GlyphG id={id} />
    </svg>
  );
}

export function NetSvg({ net, marks, cell = 60 }: { net: NetFace[]; marks?: number[]; cell?: number }) {
  const W = Math.max(...net.map((f) => f.x)) + 1;
  const H = Math.max(...net.map((f) => f.y)) + 1;
  const pad = 6;
  const mark = new Set(marks ?? []);
  return (
    <svg viewBox={`${-pad} ${-pad} ${W * cell + 2 * pad} ${H * cell + 2 * pad}`} width={W * cell + 2 * pad} className="sp-net" role="img" aria-label="전개도">
      {net.map((f, i) => (
        <g key={i} transform={`translate(${f.x * cell} ${f.y * cell})`}>
          <rect className={`sp-cell${mark.has(i) ? ' mark' : ''}`} width={cell} height={cell} />
          <GlyphG id={f.glyph} transform={`translate(${cell / 2} ${cell / 2}) scale(${(cell / 100) * 0.9}) rotate(${90 * f.rot})`} />
        </g>
      ))}
    </svg>
  );
}


const TONE = ['sp-face fx', 'sp-face fy', 'sp-face fz'];

/** 무늬가 그려진 정육면체 하나 */
export function GlyphCube({ net, view, s = 56 }: { net: NetFace[]; view: CubeView; s?: number }) {
  const pts = FACE_PTS.flat().map((p) => proj(p, s));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - 4, y0 = Math.min(...ys) - 4, w = Math.max(...xs) - x0 + 4, h = Math.max(...ys) - y0 + 4;
  return (
    <svg viewBox={`${x0} ${y0} ${w} ${h}`} width={w} className="sp-iso" aria-hidden="true">
      {view.map((fv, d) => {
        const poly = FACE_PTS[d].map((p) => proj(p, s).join(',')).join(' ');
        // 무늬 100 단위 → 면 한 변의 85%
        const mx = faceMatrix(d, mul2(fv.m as Mat2, rotPow(net[fv.face].rot)), s, 0.0085);
        return (
          <g key={d}>
            <polygon className="sp-face-bg" points={poly} />
            <polygon className={TONE[d]} points={poly} />
            <GlyphG id={net[fv.face].glyph} transform={`matrix(${mx.join(' ')})`} />
          </g>
        );
      })}
    </svg>
  );
}

/** 쌓기나무 (등각, 뒤에서 앞으로 칠하기). box 를 주면 여러 그림의 크기를 맞춘다 */
export function polyBox(cells: Cell3[], s: number, floor?: { nx: number; ny: number }) {
  const pts: [number, number][] = [];
  for (const [x, y, z] of cells) for (const f of FACE_PTS) for (const p of f) pts.push(proj([x + p[0], y + p[1], z + p[2]], s));
  if (floor) for (const p of [[0, 0, 0], [floor.nx, 0, 0], [0, floor.ny, 0], [floor.nx, floor.ny, 0]] as V3[]) pts.push(proj(p, s));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export function PolyCubes({
  cells, s = 24, floor, box, label,
}: { cells: Cell3[]; s?: number; floor?: { nx: number; ny: number }; box?: { w: number; h: number }; label?: string }) {
  const b = polyBox(cells, s, floor);
  const pad = 4;
  const w = box?.w ?? b.x1 - b.x0, h = box?.h ?? b.y1 - b.y0;
  const vx = (b.x0 + b.x1) / 2 - w / 2 - pad, vy = (b.y0 + b.y1) / 2 - h / 2 - pad;
  const has = new Set(cells.map((c) => c.join(',')));
  const sorted = cells.slice().sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
  const floorLines: [number, number, number, number][] = [];
  if (floor) {
    for (let x = 0; x <= floor.nx; x++) floorLines.push([...proj([x, 0, 0], s), ...proj([x, floor.ny, 0], s)]);
    for (let y = 0; y <= floor.ny; y++) floorLines.push([...proj([0, y, 0], s), ...proj([floor.nx, y, 0], s)]);
  }
  return (
    <svg viewBox={`${vx} ${vy} ${w + 2 * pad} ${h + 2 * pad}`} width={w + 2 * pad} className="sp-iso" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {floorLines.map((l, i) => <line key={`f${i}`} className="sp-floor" x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} />)}
      {sorted.map(([x, y, z]) => (
        <g key={`${x},${y},${z}`}>
          {FACE_PTS.map((f, d) => {
            const nb = d === 0 ? `${x + 1},${y},${z}` : d === 1 ? `${x},${y + 1},${z}` : `${x},${y},${z + 1}`;
            if (has.has(nb)) return null;
            const poly = f.map((p) => proj([x + p[0], y + p[1], z + p[2]], s).join(',')).join(' ');
            return (
              <g key={d}>
                <polygon className="sp-face-bg" points={poly} />
                <polygon className={TONE[d]} points={poly} />
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

/** 한 방향에서 본 모양: 열마다 높이 (아래부터 채움) */
export function ElevationGrid({ heights, rows, cell = 18 }: { heights: number[]; rows: number; cell?: number }) {
  const w = heights.length * cell, h = rows * cell;
  return (
    <svg viewBox={`-1 -1 ${w + 2} ${h + 2}`} width={w + 2} className="sp-grid" aria-hidden="true">
      {heights.map((v, c) =>
        Array.from({ length: rows }, (_, r) => (
          <rect key={`${c}-${r}`} className={rows - r <= v ? 'on' : 'off'} x={c * cell} y={r * cell} width={cell} height={cell} />
        )),
      )}
      <line className="sp-ground" x1={0} y1={h} x2={w} y2={h} />
    </svg>
  );
}

/** 위에서 본 모양 */
export function TopGrid({ top, nx, ny, cell = 18 }: { top: number[]; nx: number; ny: number; cell?: number }) {
  return (
    <svg viewBox={`-1 -1 ${ny * cell + 2} ${nx * cell + 2}`} width={ny * cell + 2} className="sp-grid" aria-hidden="true">
      {top.map((v, i) => (
        <rect key={i} className={v ? 'on' : 'off'} x={(i % ny) * cell} y={Math.floor(i / ny) * cell} width={cell} height={cell} />
      ))}
    </svg>
  );
}

/** 방향 안내: 작은 정육면체에 '앞'·'오른쪽' */
export function DirectionLegend() {
  const s = 26;
  const p = (v: V3) => proj(v, s);
  const fx = p([1, 0.5, 0.5]), fy = p([0.5, 1, 0.5]);
  const b = polyBox([[0, 0, 0]], s);
  return (
    <svg viewBox={`${b.x0 - 34} ${b.y0 - 2} ${b.x1 - b.x0 + 68} ${b.y1 - b.y0 + 4}`} width={b.x1 - b.x0 + 68} className="sp-iso sp-legend" aria-label="왼쪽 아래 면이 앞, 오른쪽 아래 면이 오른쪽" role="img">
      {FACE_PTS.map((f, d) => (
        <g key={d}>
          <polygon className="sp-face-bg" points={f.map((q) => p(q).join(',')).join(' ')} />
          <polygon className={TONE[d]} points={f.map((q) => p(q).join(',')).join(' ')} />
        </g>
      ))}
      <text x={fx[0] - 16} y={fx[1] + 10} textAnchor="end">앞</text>
      <text x={fy[0] + 16} y={fy[1] + 10} textAnchor="start">오른쪽</text>
    </svg>
  );
}
