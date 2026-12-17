/**
 * 공간 지각 계산 (순수 TS): 회전 24가지, 전개도 접기, 정육면체 그림 일치 판정,
 * 쌓기나무 정규형·보임 검사, 세 방향에서 본 모양.
 */
import { glyphKey, mul2, rotPow, type Mat2 } from './glyphs';
import type { Cell3, CubeView, NetFace } from './types';

export type V3 = [number, number, number];
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]];
const eq3 = (a: V3, b: V3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** 3×3 정수 행렬 (행 우선) */
export type M3 = number[];
export const apply3 = (m: M3, v: V3): V3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

/** 행렬식이 1 인 부호 있는 순열 행렬 24개 (정육면체 회전). 0번은 항등 */
export const ROTATIONS: M3[] = (() => {
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  const out: M3[] = [];
  for (const p of perms) for (let s = 0; s < 8; s++) {
    const m = Array(9).fill(0);
    for (let r = 0; r < 3; r++) m[r * 3 + p[r]] = s & (1 << r) ? -1 : 1;
    const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    if (det === 1) out.push(m);
  }
  return out;
})();

// ── 전개도 접기 ───────────────────────────────────
export interface Frame {
  n: V3;
  ex: V3;
  ey: V3;
}

/**
 * 전개도를 바깥에서 본 그림으로 보고 접는다. 칸의 오른쪽(+x)·아래(+y) 방향이 3차원에서 어디인지와 바깥 법선.
 * 첫 칸: n=(0,0,−1), ex=(1,0,0), ey=(0,1,0). 정육면체 전개도가 아니면 null.
 */
export function fold(net: { x: number; y: number }[]): Frame[] | null {
  const frames: (Frame | null)[] = net.map(() => null);
  frames[0] = { n: [0, 0, -1], ex: [1, 0, 0], ey: [0, 1, 0] };
  const queue = [0];
  while (queue.length) {
    const i = queue.shift()!;
    const f = frames[i]!;
    net.forEach((c, j) => {
      if (frames[j]) return;
      const dx = c.x - net[i].x, dy = c.y - net[i].y;
      if (Math.abs(dx) + Math.abs(dy) !== 1) return;
      let g: Frame;
      if (dx === 1) g = { n: f.ex, ex: neg(f.n), ey: f.ey };
      else if (dx === -1) g = { n: neg(f.ex), ex: f.n, ey: f.ey };
      else if (dy === 1) g = { n: f.ey, ex: f.ex, ey: neg(f.n) };
      else g = { n: neg(f.ey), ex: f.ex, ey: f.n };
      frames[j] = g;
      queue.push(j);
    });
  }
  if (frames.some((f) => !f)) return null;
  const ns = frames.map((f) => f!.n.join(','));
  if (new Set(ns).size !== 6) return null;
  return frames as Frame[];
}

/** 마주 보는 면 번호 */
export function oppositeOf(frames: Frame[], i: number): number {
  return frames.findIndex((f) => eq3(f.n, neg(frames[i].n)));
}

// ── 정육면체 그림 ─────────────────────────────────
/** 그림에 보이는 세 방향과 그 면의 기준 좌표축 (Ex=그림에서 오른쪽, Ey=아래쪽) */
export const VIS: { d: V3; Ex: V3; Ey: V3 }[] = [
  { d: [1, 0, 0], Ex: [0, 1, 0], Ey: [0, 0, -1] },
  { d: [0, 1, 0], Ex: [-1, 0, 0], Ey: [0, 0, -1] },
  { d: [0, 0, 1], Ex: [0, 1, 0], Ey: [1, 0, 0] },
];

/** 회전 R 로 놓인 정육면체의 그림 */
export function viewOf(frames: Frame[], R: M3): CubeView {
  return VIS.map(({ d, Ex, Ey }) => {
    const face = frames.findIndex((f) => eq3(apply3(R, f.n), d));
    const ex = apply3(R, frames[face].ex), ey = apply3(R, frames[face].ey);
    return { face, m: [dot3(ex, Ex), dot3(ey, Ex), dot3(ex, Ey), dot3(ey, Ey)] as Mat2 };
  }) as CubeView;
}

/** 보이는 그대로의 모양 키 (무늬 대칭까지 반영) */
export function viewKey(net: NetFace[], v: CubeView): string {
  return v.map((f) => glyphKey(net[f.face].glyph, mul2(f.m, rotPow(net[f.face].rot)))).join(' | ');
}

/** 이 전개도로 접은 정육면체의 24가지 그림 키 */
export function validViewKeys(net: NetFace[]): Set<string> {
  const frames = fold(net);
  if (!frames) return new Set();
  return new Set(ROTATIONS.map((R) => viewKey(net, viewOf(frames, R))));
}

// ── 쌓기나무 ─────────────────────────────────────
export function normalize(cells: Cell3[]): Cell3[] {
  const mn = [0, 1, 2].map((i) => Math.min(...cells.map((c) => c[i])));
  return cells
    .map((c) => [c[0] - mn[0], c[1] - mn[1], c[2] - mn[2]] as Cell3)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
}
export const cellsKey = (cells: Cell3[]) => normalize(cells).map((c) => c.join(',')).join(';');
export const rotateCells = (cells: Cell3[], R: M3) => cells.map((c) => apply3(R, c) as Cell3);
export const mirrorCells = (cells: Cell3[]) => cells.map(([x, y, z]) => [-x, y, z] as Cell3);

/** 돌려서 같은 모양이면 같은 키 */
export function canonKey(cells: Cell3[]): string {
  let best = '';
  for (const R of ROTATIONS) {
    const k = cellsKey(rotateCells(cells, R));
    if (!best || k < best) best = k;
  }
  return best;
}

export function connected(cells: Cell3[]): boolean {
  if (!cells.length) return false;
  const set = new Set(cells.map((c) => c.join(',')));
  const seen = new Set([cells[0].join(',')]);
  const stack = [cells[0]];
  while (stack.length) {
    const [x, y, z] = stack.pop()!;
    for (const [dx, dy, dz] of DIRS) {
      const k = `${x + dx},${y + dy},${z + dz}`;
      if (set.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([x + dx, y + dy, z + dz]);
      }
    }
  }
  return seen.size === cells.length;
}
export const DIRS: Cell3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/**
 * 등각 그림에서 블록마다 보이는 삼각형 조각 수 (한 면 = 삼각형 2개, 블록 하나 = 최대 6개).
 * 보는 방향 (1,1,1): x+y+z 가 큰 블록이 앞.
 */
export function visibleTris(cells: Cell3[]): { per: number[]; topFull: boolean[] } {
  const owner = new Map<string, { i: number; depth: number; face: number }>();
  cells.forEach(([x, y, z], i) => {
    const i0 = x - z, j0 = y - z, depth = x + y + z;
    const tris: [number, number, number, number][] = [
      [i0 - 1, j0 - 1, 0, 2], [i0 - 1, j0 - 1, 1, 2], // 위
      [i0, j0 - 1, 1, 0], [i0, j0, 0, 0], // +x
      [i0 - 1, j0, 0, 1], [i0, j0, 1, 1], // +y
    ];
    for (const [a, b, t, face] of tris) {
      const k = `${a},${b},${t}`;
      const cur = owner.get(k);
      if (!cur || cur.depth < depth) owner.set(k, { i, depth, face });
    }
  });
  const per = cells.map(() => 0);
  const top = cells.map(() => 0);
  for (const o of owner.values()) {
    per[o.i]++;
    if (o.face === 2) top[o.i]++;
  }
  return { per, topFull: top.map((t) => t === 2) };
}

// ── 세 방향에서 본 모양 (높이 지도) ─────────────────
export function heightCells(h: number[], ny: number): Cell3[] {
  const out: Cell3[] = [];
  h.forEach((v, i) => {
    for (let z = 0; z < v; z++) out.push([Math.floor(i / ny), i % ny, z]);
  });
  return out;
}

export function viewsOf(h: number[], nx: number, ny: number) {
  const at = (x: number, y: number) => h[x * ny + y];
  const front = Array.from({ length: ny }, (_, y) => Math.max(...Array.from({ length: nx }, (_, x) => at(x, y))));
  const side = Array.from({ length: nx }, (_, i) => Math.max(...Array.from({ length: ny }, (_, y) => at(nx - 1 - i, y))));
  const top = h.map((v) => (v > 0 ? 1 : 0));
  return { front, side, top };
}

// ── 그림 좌표 (화면) ──────────────────────────────
const C30 = Math.cos(Math.PI / 6);
/** 등각 투영: x→왼쪽 아래, y→오른쪽 아래, z→위 (화면 y 는 아래가 +) */
export const proj = (v: V3, s: number): [number, number] => [(v[1] - v[0]) * C30 * s, ((v[0] + v[1]) / 2 - v[2]) * s];

/** 단위 정육면체에서 보이는 세 면(+x,+y,+z)의 꼭짓점 */
export const FACE_PTS: V3[][] = [
  [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
  [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
];

/**
 * 보이는 면 d 위에 무늬를 그리는 SVG matrix(a b c d e f).
 * M = 무늬(전개도 칸) 좌표 → 그림 면 기준 좌표, k = 무늬 1단위의 면 비율 (0.01 이면 −50..50 이 면 전체)
 */
export function faceMatrix(d: number, M: number[], s: number, k: number): number[] {
  const { Ex, Ey } = VIS[d];
  const c = [0, 1, 2].map((i) => (FACE_PTS[d][0][i] + FACE_PTS[d][2][i]) / 2) as V3;
  const [cx, cy] = proj(c, s);
  const ex = proj(Ex, s), ey = proj(Ey, s);
  return [
    (ex[0] * M[0] + ey[0] * M[2]) * k, (ex[1] * M[0] + ey[1] * M[2]) * k,
    (ex[0] * M[1] + ey[0] * M[3]) * k, (ex[1] * M[1] + ey[1] * M[3]) * k,
    cx, cy,
  ];
}