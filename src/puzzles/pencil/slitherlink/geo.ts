/**
 * 슬리더링크 판의 기하.
 *   칸   c = r*w + col                         (r < h, col < w)
 *   점   d = r*(w+1) + col                     (r ≤ h, col ≤ w)
 *   가로 변 e = r*w + col                      (r ≤ h, col < w)  점 (r,col)–(r,col+1)
 *   세로 변 e = NH + r*(w+1) + col             (r < h, col ≤ w)  점 (r,col)–(r+1,col)
 */

export interface Geo {
  w: number;
  h: number;
  nc: number;
  nd: number;
  nh: number;
  ne: number;
  /** 칸의 변 [위, 아래, 왼쪽, 오른쪽] */
  cellEdges: number[][];
  /** 칸의 꼭짓점 [왼위, 오른위, 왼아래, 오른아래] */
  cellDots: number[][];
  /** 점에 닿는 변 */
  dotEdges: number[][];
  edgeDots: [number, number][];
  /** 변 양쪽 칸 (판 밖 = -1). 가로 변: [위, 아래], 세로 변: [왼쪽, 오른쪽] */
  edgeCells: [number, number][];
  /** 두 점 사이 변 (없으면 -1) */
  edgeBetween(a: number, b: number): number;
}

const cache = new Map<string, Geo>();

export function geoOf(w: number, h: number): Geo {
  const key = `${w}x${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const nc = w * h;
  const nd = (w + 1) * (h + 1);
  const nh = (h + 1) * w;
  const ne = nh + h * (w + 1);
  const D = (r: number, c: number) => r * (w + 1) + c;
  const H = (r: number, c: number) => r * w + c;
  const V = (r: number, c: number) => nh + r * (w + 1) + c;
  const cellEdges: number[][] = [];
  const cellDots: number[][] = [];
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      cellEdges.push([H(r, c), H(r + 1, c), V(r, c), V(r, c + 1)]);
      cellDots.push([D(r, c), D(r, c + 1), D(r + 1, c), D(r + 1, c + 1)]);
    }
  }
  const edgeDots: [number, number][] = [];
  const edgeCells: [number, number][] = [];
  for (let r = 0; r <= h; r++) {
    for (let c = 0; c < w; c++) {
      edgeDots.push([D(r, c), D(r, c + 1)]);
      edgeCells.push([r > 0 ? (r - 1) * w + c : -1, r < h ? r * w + c : -1]);
    }
  }
  for (let r = 0; r < h; r++) {
    for (let c = 0; c <= w; c++) {
      edgeDots.push([D(r, c), D(r + 1, c)]);
      edgeCells.push([c > 0 ? r * w + c - 1 : -1, c < w ? r * w + c : -1]);
    }
  }
  const dotEdges: number[][] = Array.from({ length: nd }, () => []);
  edgeDots.forEach(([a, b], e) => {
    dotEdges[a].push(e);
    dotEdges[b].push(e);
  });
  const g: Geo = {
    w, h, nc, nd, nh, ne, cellEdges, cellDots, dotEdges, edgeDots, edgeCells,
    edgeBetween(a, b) {
      for (const e of dotEdges[a]) {
        const [x, y] = edgeDots[e];
        if ((x === a && y === b) || (x === b && y === a)) return e;
      }
      return -1;
    },
  };
  cache.set(key, g);
  return g;
}

export const isHoriz = (g: Geo, e: number) => e < g.nh;

/** 변의 화면 좌표 (칸 단위): 양 끝 점 */
export function dotRC(g: Geo, d: number): [number, number] {
  return [Math.floor(d / (g.w + 1)), d % (g.w + 1)];
}

export function parseClues(p: { w: number; h: number; clues: string }): number[] {
  return Array.from(p.clues, (ch) => (ch >= '0' && ch <= '3' ? Number(ch) : -1));
}

// ── 한국어 이름 ─────────────────────────────

export const cellName = (g: Geo, c: number) => `${Math.floor(c / g.w) + 1}행 ${(c % g.w) + 1}열`;

const SIDE = ['위쪽', '아래쪽', '왼쪽', '오른쪽'];

/** "3행 2열 칸의 위쪽 변". ref 칸이 주어지고 그 칸의 변이면 그 칸 기준으로 */
export function edgeName(g: Geo, e: number, ref?: number): string {
  if (ref !== undefined && ref >= 0) {
    const k = g.cellEdges[ref].indexOf(e);
    if (k >= 0) return `${cellName(g, ref)} 칸의 ${SIDE[k]} 변`;
  }
  const [a, b] = g.edgeCells[e];
  const horiz = isHoriz(g, e);
  if (b >= 0) return `${cellName(g, b)} 칸의 ${horiz ? '위쪽' : '왼쪽'} 변`;
  return `${cellName(g, a)} 칸의 ${horiz ? '아래쪽' : '오른쪽'} 변`;
}

const CORNER = ['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래'];

/** "3행 2열 칸의 왼쪽 위 꼭짓점" */
export function dotName(g: Geo, d: number, ref?: number): string {
  if (ref !== undefined && ref >= 0) {
    const k = g.cellDots[ref].indexOf(d);
    if (k >= 0) return `${cellName(g, ref)} 칸의 ${CORNER[k]} 꼭짓점`;
  }
  const [r, c] = dotRC(g, d);
  const cr = Math.min(r, g.h - 1);
  const cc = Math.min(c, g.w - 1);
  const cell = cr * g.w + cc;
  return `${cellName(g, cell)} 칸의 ${CORNER[g.cellDots[cell].indexOf(d)]} 꼭짓점`;
}
