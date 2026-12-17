/**
 * 성냥개비 퍼즐의 판 읽기·전수 탐색 (Node·브라우저 공용 순수 TS).
 *
 * 숫자 모양 (일곱 막대, 고정): 1 = 오른쪽 두 개비(b,c), 7 = a,b,c (세 개비),
 * 6 = 위 가로가 있는 여섯 개비(a,c,d,e,f,g), 9 = 아래 가로가 있는 여섯 개비(a,b,c,d,f,g).
 * 다른 변형(네 개비 7, 다섯 개비 9 등)은 숫자로 인정하지 않는다.
 */
import type { MatchPuzzle, ShapePuzzle } from './types';

// ── 등식 ─────────────────────────────────────────
/** 숫자 0~9 의 막대 비트 (a=1 b=2 c=4 d=8 e=16 f=32 g=64) */
export const DIGIT_MASK = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
const DIGIT_OF = new Map(DIGIT_MASK.map((m, d) => [m, d]));
/** 연산 칸 비트 (위 가로=1, 아래 가로=2, 세로=4) */
export const OP_MASK: Record<string, number> = { '-': 1, '+': 5, '=': 3 };
const OP_OF = new Map(Object.entries(OP_MASK).map(([s, m]) => [m, s]));

export interface Slot {
  type: 'd' | 'o';
  /** 첫 개비 위치 번호 */
  base: number;
  size: number;
  /** 숫자 칸: 몇 번째 수인가 (0,1,2) */
  num: number;
}

const slotCache = new Map<string, Slot[]>();
export function eqSlots(layout: number[]): Slot[] {
  const key = layout.join(',');
  const hit = slotCache.get(key);
  if (hit) return hit;
  const slots: Slot[] = [];
  let base = 0;
  layout.forEach((len, ni) => {
    if (ni > 0) {
      slots.push({ type: 'o', base, size: 3, num: ni - 1 });
      base += 3;
    }
    for (let i = 0; i < len; i++) {
      slots.push({ type: 'd', base, size: 7, num: ni });
      base += 7;
    }
  });
  slotCache.set(key, slots);
  return slots;
}

export const eqPositionCount = (layout: number[]) => layout.reduce((a, b) => a + b, 0) * 7 + (layout.length - 1) * 3;

/** 위치 → 칸 번호 */
export function slotOfPos(layout: number[], pos: number): number {
  const slots = eqSlots(layout);
  for (let i = 0; i < slots.length; i++) if (pos >= slots[i].base && pos < slots[i].base + slots[i].size) return i;
  return -1;
}

/** 칸마다 기호 ('0'~'9', '+', '-', '=') 또는 null(알 수 없는 모양) */
export function eqSymbols(layout: number[], has: ArrayLike<number>): (string | null)[] {
  return eqSlots(layout).map((s) => {
    let m = 0;
    for (let i = 0; i < s.size; i++) if (has[s.base + i]) m |= 1 << i;
    if (s.type === 'd') {
      const d = DIGIT_OF.get(m);
      return d === undefined ? null : String(d);
    }
    return OP_OF.get(m) ?? null;
  });
}

export interface EqReading {
  symbols: (string | null)[];
  /** 모든 칸이 올바른 기호이고 '='가 꼭 하나, 두 자리 수가 0으로 시작하지 않음 */
  wellFormed: boolean;
  truth: boolean;
}

export function readEq(layout: number[], has: ArrayLike<number>): EqReading {
  const symbols = eqSymbols(layout, has);
  const bad = { symbols, wellFormed: false, truth: false };
  if (symbols.some((s) => s === null)) return bad;
  const nums: number[] = [];
  const ops: string[] = [];
  let cur = '';
  for (let i = 0; i < symbols.length; i++) {
    const s = symbols[i]!;
    if (s >= '0' && s <= '9') cur += s;
    else {
      nums.push(parseNum(cur));
      cur = '';
      ops.push(s);
    }
  }
  nums.push(parseNum(cur));
  if (nums.some((n) => Number.isNaN(n))) return bad;
  if (ops.filter((o) => o === '=').length !== 1) return bad;
  const eq = ops.indexOf('=');
  const side = (from: number, to: number) => {
    let v = nums[from];
    for (let i = from; i < to; i++) v = ops[i] === '+' ? v + nums[i + 1] : v - nums[i + 1];
    return v;
  };
  const left = side(0, eq);
  const right = side(eq + 1, ops.length);
  return { symbols, wellFormed: true, truth: left === right };
}

function parseNum(s: string): number {
  if (s.length > 1 && s[0] === '0') return NaN;
  return Number(s);
}

/** 화면·글에 쓰는 식: "9 − 3 = 6" (알 수 없는 칸은 ?) */
export function eqText(layout: number[], symbols: (string | null)[]): string {
  const slots = eqSlots(layout);
  let out = '';
  symbols.forEach((s, i) => {
    if (slots[i].type === 'o') out += ` ${s === '-' ? '−' : (s ?? '?')} `;
    else out += s ?? '?';
  });
  return out;
}

// ── 도형 ─────────────────────────────────────────
export interface SquareDef {
  size: number;
  x: number;
  y: number;
  edges: number[];
}

export const hEdge = (w: number, x: number, y: number) => y * w + x;
export const vEdge = (w: number, h: number, x: number, y: number) => (h + 1) * w + y * (w + 1) + x;
export const shapePositionCount = (w: number, h: number) => (h + 1) * w + h * (w + 1);

const squareCache = new Map<string, SquareDef[]>();
export function shapeSquares(w: number, h: number): SquareDef[] {
  const key = `${w}x${h}`;
  const hit = squareCache.get(key);
  if (hit) return hit;
  const out: SquareDef[] = [];
  for (let s = 1; s <= Math.min(w, h); s++) {
    for (let y = 0; y + s <= h; y++) {
      for (let x = 0; x + s <= w; x++) {
        const edges: number[] = [];
        for (let i = 0; i < s; i++) {
          edges.push(hEdge(w, x + i, y), hEdge(w, x + i, y + s), vEdge(w, h, x, y + i), vEdge(w, h, x + s, y + i));
        }
        out.push({ size: s, x, y, edges });
      }
    }
  }
  squareCache.set(key, out);
  return out;
}

export interface ShapeReading {
  /** 완성된 정사각형 (shapeSquares 의 번호) */
  squares: number[];
  /** 어느 정사각형에도 속하지 않는 개비 수 */
  loose: number;
  sameSize: boolean;
  noShare: boolean;
}

export function readShape(w: number, h: number, has: ArrayLike<number>): ShapeReading {
  const defs = shapeSquares(w, h);
  const total = shapePositionCount(w, h);
  const use = new Uint8Array(total);
  const squares: number[] = [];
  let noShare = true;
  for (let i = 0; i < defs.length; i++) {
    const e = defs[i].edges;
    let ok = true;
    for (let j = 0; j < e.length; j++) if (!has[e[j]]) { ok = false; break; }
    if (!ok) continue;
    squares.push(i);
    for (let j = 0; j < e.length; j++) {
      if (use[e[j]]) noShare = false;
      use[e[j]]++;
    }
  }
  let loose = 0;
  for (let i = 0; i < total; i++) if (has[i] && !use[i]) loose++;
  const size0 = squares.length ? defs[squares[0]].size : 0;
  const sameSize = squares.every((s) => defs[s].size === size0);
  return { squares, loose, sameSize, noShare };
}

export function shapeGoal(p: Pick<ShapePuzzle, 'w' | 'h' | 'target' | 'cond'>, r: ShapeReading): boolean {
  if (r.squares.length !== p.target || r.loose > 0 || p.target === 0) return false;
  if (p.cond === 'same-size') return r.sameSize;
  if (p.cond === 'no-share') return r.noShare;
  return true;
}

/** 크기별 정사각형 개수 (1×1, 2×2, …) */
export function sizeCounts(w: number, h: number, squares: number[]): number[] {
  const defs = shapeSquares(w, h);
  const out = Array(Math.min(w, h)).fill(0);
  for (const s of squares) out[defs[s].size - 1]++;
  return out;
}

// ── 공통: 전수 탐색 ────────────────────────────────
export const positionCount = (p: MatchPuzzle) => (p.kind === 'eq' ? eqPositionCount(p.layout) : shapePositionCount(p.w, p.h));

const comboCache = new Map<string, number[][]>();
function combos(n: number, j: number): number[][] {
  const key = `${n}/${j}`;
  const hit = comboCache.get(key);
  if (hit) return hit;
  const out: number[][] = [];
  const cur: number[] = [];
  const rec = (start: number) => {
    if (cur.length === j) {
      out.push(cur.slice());
      return;
    }
    for (let i = start; i <= n - (j - cur.length); i++) {
      cur.push(i);
      rec(i + 1);
      cur.pop();
    }
  };
  rec(0);
  comboCache.set(key, out);
  return out;
}

const choose = (n: number, k: number) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return Math.round(r);
};

/** 개비 1~k 개를 옮겨 만들 수 있는 모든 배치의 수 */
export function searchSpace(total: number, n: number, k: number): number {
  let s = 0;
  for (let j = 1; j <= k; j++) s += choose(n, j) * choose(total - n, j);
  return s;
}

/**
 * 처음 배치에서 개비 j(1..k)개를 옮긴 모든 배치를 차례로 넘긴다.
 * fn 이 true 를 돌려주면 멈춘다. cfg 는 재사용되므로 복사해서 쓸 것.
 */
export function forEachMove(
  start: number[], total: number, k: number,
  fn: (cfg: Uint8Array, removed: number[], added: number[]) => boolean | void,
): void {
  const cfg = new Uint8Array(total);
  for (const s of start) cfg[s] = 1;
  const occ = start.slice().sort((a, b) => a - b);
  const emp: number[] = [];
  for (let i = 0; i < total; i++) if (!cfg[i]) emp.push(i);
  for (let j = 1; j <= k; j++) {
    const R = combos(occ.length, j);
    const A = combos(emp.length, j);
    for (const r of R) {
      const removed = r.map((i) => occ[i]);
      for (const x of removed) cfg[x] = 0;
      for (const a of A) {
        const added = a.map((i) => emp[i]);
        for (const x of added) cfg[x] = 1;
        const stop = fn(cfg, removed, added);
        for (const x of added) cfg[x] = 0;
        if (stop) {
          for (const x of removed) cfg[x] = 1;
          return;
        }
      }
      for (const x of removed) cfg[x] = 1;
    }
  }
}

export function toCfg(total: number, sticks: number[]): Uint8Array {
  const c = new Uint8Array(total);
  for (const s of sticks) c[s] = 1;
  return c;
}

/** 이 배치가 목표(올바른 식 / 조건을 만족하는 도형)인가 */
export function isGoal(p: MatchPuzzle, has: ArrayLike<number>): boolean {
  if (p.kind === 'eq') {
    const r = readEq(p.layout, has);
    return r.wellFormed && r.truth;
  }
  return shapeGoal(p, readShape(p.w, p.h, has));
}

/** 그럴듯한 오답: 등식은 모양은 맞지만 거짓인 식, 도형은 정사각형 수는 맞지만 조건(남는 개비·추가 조건)이 어긋난 것 */
function isNearMiss(p: MatchPuzzle, has: ArrayLike<number>): boolean {
  if (p.kind === 'eq') {
    const r = readEq(p.layout, has);
    return r.wellFormed && !r.truth;
  }
  const r = readShape(p.w, p.h, has);
  return r.squares.length === p.target && !shapeGoal(p, r);
}

export interface Found {
  removed: number[];
  added: number[];
  sticks: number[];
}

export interface Analysis {
  /** 처음 배치가 이미 목표인가 (그러면 문제로 쓸 수 없다) */
  startIsGoal: boolean;
  solutions: Found[];
  nearMiss: number;
  space: number;
}

/** 1~k 개 옮기기 전수 탐색. limit 개의 해를 찾으면 멈춘다 (nearMiss 는 그때까지의 값). */
export function analyze(p: MatchPuzzle, limit = Infinity): Analysis {
  const total = positionCount(p);
  const startIsGoal = isGoal(p, toCfg(total, p.sticks));
  const solutions: Found[] = [];
  let nearMiss = 0;
  if (!(startIsGoal && limit <= 1)) {
    forEachMove(p.sticks, total, p.k, (cfg, removed, added) => {
      if (isGoal(p, cfg)) {
        const sticks: number[] = [];
        for (let i = 0; i < total; i++) if (cfg[i]) sticks.push(i);
        solutions.push({ removed: removed.slice(), added: added.slice(), sticks });
        if (solutions.length + (startIsGoal ? 1 : 0) >= limit) return true;
      } else if (isNearMiss(p, cfg)) nearMiss++;
      return false;
    });
  }
  return { startIsGoal, solutions, nearMiss, space: searchSpace(total, p.sticks.length, p.k) };
}

/** 처음 배치에서 빠진 개비 수 (= 옮긴 개수) */
export function movedCount(start: number[], placed: number[]): number {
  const s = new Set(placed);
  return start.filter((x) => !s.has(x)).length;
}

export const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
export const sortNum = (a: number[]) => a.slice().sort((x, y) => x - y);
