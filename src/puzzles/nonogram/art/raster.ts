/**
 * 직접 그린 도트 그림을 위한 작은 도형 언어.
 * 좌표는 0~1 정사각형 (x 오른쪽, y 아래). 앞에서부터 차례로 칠하고, v=0 이면 지운다.
 * 원하는 크기(15·20·25·30)로 래스터화해 같은 그림을 여러 판 크기로 쓸 수 있다.
 */
export type Pt = [number, number];
/** v = 컬러판의 색(0 지우기), m = 흑백판에서의 값 (생략하면 v>0 → 1) */
export type Op = (
  | { op: 'circle'; c: Pt; r: number }
  | { op: 'ellipse'; c: Pt; rx: number; ry: number; rot?: number }
  | { op: 'rect'; p: Pt; w: number; h: number }
  | { op: 'poly'; pts: Pt[] }
  | { op: 'line'; a: Pt; b: Pt; w: number }
  | { op: 'ring'; c: Pt; r: number; w: number; from?: number; to?: number }
) & { v: number; m?: number };

export interface Motif {
  id: string;
  title: string;
  /** 색 1..3 의 표시색 */
  palette: string[];
  ops: Op[];
}

function inPoly(x: number, y: number, pts: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distSeg(x: number, y: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

function hit(op: Op, x: number, y: number, minW: number): boolean {
  switch (op.op) {
    case 'circle':
      return Math.hypot(x - op.c[0], y - op.c[1]) <= op.r;
    case 'ellipse': {
      const rot = ((op.rot ?? 0) * Math.PI) / 180;
      const dx = x - op.c[0], dy = y - op.c[1];
      const u = dx * Math.cos(rot) + dy * Math.sin(rot);
      const v = -dx * Math.sin(rot) + dy * Math.cos(rot);
      return (u * u) / (op.rx * op.rx) + (v * v) / (op.ry * op.ry) <= 1;
    }
    case 'rect':
      return x >= op.p[0] && x <= op.p[0] + op.w && y >= op.p[1] && y <= op.p[1] + op.h;
    case 'poly':
      return inPoly(x, y, op.pts);
    case 'line':
      return distSeg(x, y, op.a, op.b) <= Math.max(op.w, minW) / 2;
    case 'ring': {
      const d = Math.hypot(x - op.c[0], y - op.c[1]);
      const w = Math.max(op.w, minW);
      if (d > op.r || d < op.r - w) return false;
      if (op.from === undefined) return true;
      let ang = (Math.atan2(y - op.c[1], x - op.c[0]) * 180) / Math.PI;
      if (ang < 0) ang += 360;
      const from = op.from, to = op.to ?? 360;
      return from <= to ? ang >= from && ang <= to : ang >= from || ang <= to;
    }
  }
}

export interface RasterOpts {
  size: number;
  /** 축소·이동·좌우 뒤집기로 같은 그림의 변주 */
  scale?: number;
  dx?: number;
  dy?: number;
  mirror?: boolean;
  /** 흑백판으로 그리기 */
  mono?: boolean;
}

/** 3×3 표본 다수결로 래스터화 */
export function rasterize(m: Motif, o: RasterOpts): number[] {
  const n = o.size;
  const sc = o.scale ?? 1;
  const out = new Array(n * n).fill(0);
  const minW = 1.05 / n / sc;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const votes = new Map<number, number>();
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          let x = (c + (j + 0.5) / 3) / n;
          const yy = (r + (i + 0.5) / 3) / n;
          if (o.mirror) x = 1 - x;
          // 그림 좌표로 역변환
          const gx = (x - 0.5 - (o.dx ?? 0)) / sc + 0.5;
          const gy = (yy - 0.5 - (o.dy ?? 0)) / sc + 0.5;
          let v = 0;
          for (const op of m.ops) {
            if (hit(op, gx, gy, minW)) v = o.mono ? (op.m ?? (op.v ? 1 : 0)) : op.v;
          }
          votes.set(v, (votes.get(v) ?? 0) + 1);
        }
      }
      let best = 0, bestN = -1;
      for (const [v, k] of votes) if (k > bestN || (k === bestN && v > best)) [best, bestN] = [v, k];
      out[r * n + c] = best;
    }
  }
  return out;
}

export type Texture = 'solid' | 'dots' | 'stripes' | 'checker' | 'diag' | 'noise';

/** 그림 안쪽에 무늬를 넣어 추론을 어렵게 한다 (외곽선은 유지) */
export function applyTexture(img: number[], n: number, t: Texture, rnd: () => number, p = 0.25): number[] {
  if (t === 'solid') return img.slice();
  const out = img.slice();
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= n || c >= n ? 0 : img[r * n + c]);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = img[r * n + c];
      if (!v) continue;
      const interior = at(r - 1, c) && at(r + 1, c) && at(r, c - 1) && at(r, c + 1);
      if (!interior) continue;
      let clear = false;
      if (t === 'dots') clear = r % 3 === 1 && c % 3 === 1;
      else if (t === 'stripes') clear = r % 3 === 2;
      else if (t === 'checker') clear = (r + c) % 2 === 1;
      else if (t === 'diag') clear = (r + c) % 4 === 0;
      else if (t === 'noise') clear = rnd() < p;
      if (clear) out[r * n + c] = 0;
    }
  }
  return out;
}

export function toMono(img: number[]): number[] {
  return img.map((v) => (v ? 1 : 0));
}
