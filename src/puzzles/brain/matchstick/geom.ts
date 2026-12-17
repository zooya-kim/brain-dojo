/** 성냥개비 화면 좌표 (SVG 단위). 순수 함수 — 테스트에서도 쓴다. */
import { eqSlots, shapePositionCount } from './logic';
import type { MatchPuzzle } from './types';

export interface Seg { x1: number; y1: number; x2: number; y2: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface Geom {
  width: number;
  height: number;
  segs: Seg[];
  /** 힌트 표시용 영역: 등식은 칸, 도형은 격자 칸 */
  boxes: Box[];
  dots: { x: number; y: number }[];
  /** 탭 판정 거리 */
  reach: number;
}

const L = 40, GAP = 20, PAD = 16;
const U = 56, SPAD = 20;

export function geometry(p: MatchPuzzle): Geom {
  if (p.kind === 'eq') {
    const slots = eqSlots(p.layout);
    const segs: Seg[] = [];
    const boxes: Box[] = [];
    const y0 = PAD + 4;
    slots.forEach((s, i) => {
      const x0 = PAD + i * (L + GAP);
      boxes.push({ x: x0 - 8, y: y0 - 10, w: L + 16, h: 2 * L + 20 });
      if (s.type === 'd') {
        segs.push(
          { x1: x0, y1: y0, x2: x0 + L, y2: y0 }, // a
          { x1: x0 + L, y1: y0, x2: x0 + L, y2: y0 + L }, // b
          { x1: x0 + L, y1: y0 + L, x2: x0 + L, y2: y0 + 2 * L }, // c
          { x1: x0, y1: y0 + 2 * L, x2: x0 + L, y2: y0 + 2 * L }, // d
          { x1: x0, y1: y0 + L, x2: x0, y2: y0 + 2 * L }, // e
          { x1: x0, y1: y0, x2: x0, y2: y0 + L }, // f
          { x1: x0, y1: y0 + L, x2: x0 + L, y2: y0 + L }, // g
        );
      } else {
        const mid = y0 + L;
        segs.push(
          { x1: x0, y1: mid - 7, x2: x0 + L, y2: mid - 7 },
          { x1: x0, y1: mid + 9, x2: x0 + L, y2: mid + 9 },
          { x1: x0 + L / 2, y1: mid - 7 - L / 2, x2: x0 + L / 2, y2: mid - 7 + L / 2 },
        );
      }
    });
    return {
      width: PAD * 2 + slots.length * L + (slots.length - 1) * GAP,
      height: PAD * 2 + 8 + 2 * L,
      segs, boxes, dots: [], reach: 21,
    };
  }
  const { w, h } = p;
  const segs: Seg[] = [];
  for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) {
    segs.push({ x1: SPAD + x * U, y1: SPAD + y * U, x2: SPAD + (x + 1) * U, y2: SPAD + y * U });
  }
  for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) {
    segs.push({ x1: SPAD + x * U, y1: SPAD + y * U, x2: SPAD + x * U, y2: SPAD + (y + 1) * U });
  }
  if (segs.length !== shapePositionCount(w, h)) throw new Error('geometry');
  const boxes: Box[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) boxes.push({ x: SPAD + x * U + 6, y: SPAD + y * U + 6, w: U - 12, h: U - 12 });
  const dots = [];
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) dots.push({ x: SPAD + x * U, y: SPAD + y * U });
  return { width: SPAD * 2 + w * U, height: SPAD * 2 + h * U, segs, boxes, dots, reach: 27 };
}

/** 점에서 선분까지 거리 */
export function distToSeg(px: number, py: number, s: Seg): number {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (s.x1 + t * dx), py - (s.y1 + t * dy));
}

/** 후보 위치 중 가장 가까운 것 (reach 밖이면 -1) */
export function nearest(g: Geom, px: number, py: number, candidates: number[]): number {
  let best = -1, bd = g.reach;
  for (const c of candidates) {
    const d = distToSeg(px, py, g.segs[c]);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
