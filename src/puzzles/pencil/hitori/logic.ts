/**
 * 히토리 논리: 사람 기법 솔버(등급·힌트), 모순 검사, 전수 탐색(유일해 검사).
 *
 * 규칙: 같은 행·열에 같은 숫자가 두 번 남지 않도록 칸을 칠한다. 칠한 칸끼리는 가로·세로로 붙지 않고,
 * 흰 칸은 모두 한 덩어리로 이어진다. 칠할 수 있는 칸은 같은 행이나 열에 같은 숫자가 있는 칸뿐이다
 * (겹치는 숫자가 없는 칸은 처음부터 흰 칸 — 흔히 쓰는 약속이며 rulesKo 에도 적는다).
 *
 * 칸 상태(Known): -1 모름, 0 흰 칸, 1 칠한 칸.
 *
 * 기법 (쉬운 것부터 차례로 시도하고, 처음 찾은 한 수를 적용한다):
 *   P1 ht-neighbor  칠한 칸 옆은 흰 칸
 *   P1 ht-dup       흰 칸과 같은 줄의 같은 숫자는 칠한 칸
 *   P1 ht-triple    세 개 연속(a a a): 가운데는 흰 칸이라 양 끝은 칠한 칸
 *   P1 ht-sandwich  샌드위치(a x a): 가운데 x 는 흰 칸
 *   P2 ht-pair      짝 제거: 붙어 있는 같은 숫자 쌍 중 하나는 흰 칸이므로 그 줄의 다른 같은 숫자는 칠한 칸
 *   P2 ht-isolate   고립 방지: 칠하면 옆 흰 칸이 사방이 막혀 갇히는 칸은 흰 칸
 *   P3 ht-cut       흰 칸 연결성: 칠하면 흰 칸 덩어리가 둘로 끊기는 칸은 흰 칸
 *   P4 ht-assume    가정·모순 (깊이 1, P1~P3로 이어 가 모순)
 */
import type { GradeResult, Round } from '../../../core/types';
import type { HitoriPuzzle } from './types';

export type Known = Int8Array;
export const UNK = -1;

export interface Ctx {
  n: number;
  N: number;
  grid: number[];
  nb: number[][];
  /** 같은 행·열에서 숫자가 같은 다른 칸 */
  same: number[][];
  /** 줄(행 0..n-1, 열 n..2n-1)의 칸 */
  lines: number[][];
}

const CTX = new WeakMap<HitoriPuzzle, Ctx>();
export function ctxOf(p: HitoriPuzzle): Ctx {
  const hit = CTX.get(p);
  if (hit) return hit;
  const { n, grid } = p;
  const N = n * n;
  const nb: number[][] = [];
  const same: number[][] = [];
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / n), c = i % n;
    const a: number[] = [];
    if (r > 0) a.push(i - n);
    if (c > 0) a.push(i - 1);
    if (c < n - 1) a.push(i + 1);
    if (r < n - 1) a.push(i + n);
    nb.push(a);
    const s: number[] = [];
    for (let k = 0; k < n; k++) {
      const x = r * n + k, y = k * n + c;
      if (x !== i && grid[x] === grid[i]) s.push(x);
      if (y !== i && grid[y] === grid[i]) s.push(y);
    }
    same.push(s.sort((a2, b2) => a2 - b2));
  }
  const lines: number[][] = [];
  for (let r = 0; r < n; r++) lines.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) lines.push(Array.from({ length: n }, (_, r) => r * n + c));
  const ctx: Ctx = { n, N, grid, nb, same, lines };
  CTX.set(p, ctx);
  return ctx;
}

export function wellFormed(p: HitoriPuzzle): boolean {
  return !!p && Number.isInteger(p.n) && p.n >= 2 && p.n <= 16 && Array.isArray(p.grid) && p.grid.length === p.n * p.n &&
    p.grid.every((v) => Number.isInteger(v) && v >= 1 && v <= p.n);
}

export function initKnown(c: Ctx): Known {
  const k = new Int8Array(c.N).fill(UNK);
  for (let i = 0; i < c.N; i++) if (!c.same[i].length) k[i] = 0;
  return k;
}

// ── 모순 ────────────────────────────────────
export type Reason = 'adjacent' | 'dup' | 'split';
export const REASON_KO: Record<Reason, string> = {
  adjacent: '칠한 칸 두 개가 맞닿아요',
  dup: '같은 줄에 같은 숫자가 흰 칸으로 두 번 남아요',
  split: '흰 칸이 둘로 끊어져요',
};

export function contradiction(c: Ctx, k: Known): Reason | null {
  let firstWhite = -1, whites = 0;
  for (let i = 0; i < c.N; i++) {
    if (k[i] === 1) {
      for (const y of c.nb[i]) if (k[y] === 1) return 'adjacent';
    } else if (k[i] === 0) {
      whites++;
      if (firstWhite < 0) firstWhite = i;
      for (const y of c.same[i]) if (k[y] === 0) return 'dup';
    }
  }
  if (firstWhite >= 0) {
    const seen = new Uint8Array(c.N);
    seen[firstWhite] = 1;
    const q = [firstWhite];
    let got = 0;
    for (let qi = 0; qi < q.length; qi++) {
      if (k[q[qi]] === 0) got++;
      for (const y of c.nb[q[qi]]) if (!seen[y] && k[y] !== 1) { seen[y] = 1; q.push(y); }
    }
    if (got < whites) return 'split';
  }
  return null;
}

// ── 기법 ────────────────────────────────────
export type TechId = 'ht-neighbor' | 'ht-dup' | 'ht-triple' | 'ht-sandwich' | 'ht-pair' | 'ht-isolate' | 'ht-cut' | 'ht-assume';
export const TECH_LEVEL: Record<TechId, 1 | 2 | 3 | 4> = {
  'ht-neighbor': 1, 'ht-dup': 1, 'ht-triple': 1, 'ht-sandwich': 1,
  'ht-pair': 2, 'ht-isolate': 2,
  'ht-cut': 3,
  'ht-assume': 4,
};
export const TECH_NAME: Record<TechId, string> = {
  'ht-neighbor': '칠한 칸 옆은 흰 칸',
  'ht-dup': '흰 칸과 같은 숫자 칠하기',
  'ht-triple': '세 개 연속',
  'ht-sandwich': '샌드위치',
  'ht-pair': '짝 제거',
  'ht-isolate': '고립 방지',
  'ht-cut': '흰 칸 연결성',
  'ht-assume': '가정·모순',
};

export interface Step {
  tech: TechId;
  /** 정해지는 값: 0 흰 칸, 1 칠한 칸 */
  v: 0 | 1;
  cells: number[];
  /** 근거가 되는 칸 */
  focus: number[];
  reason?: Reason;
}
export type Tech = (c: Ctx, k: Known) => Step | null;

const tNeighbor: Tech = (c, k) => {
  for (let x = 0; x < c.N; x++) {
    if (k[x] !== 1) continue;
    const cells = c.nb[x].filter((y) => k[y] === UNK);
    if (cells.length) return { tech: 'ht-neighbor', v: 0, cells, focus: [x] };
  }
  return null;
};

const tDup: Tech = (c, k) => {
  for (let x = 0; x < c.N; x++) {
    if (k[x] !== 0) continue;
    const cells = c.same[x].filter((y) => k[y] === UNK);
    if (cells.length) return { tech: 'ht-dup', v: 1, cells, focus: [x] };
  }
  return null;
};

const tTriple: Tech = (c, k) => {
  for (const line of c.lines) {
    for (let j = 0; j + 2 < line.length; j++) {
      const [a, b, d] = [line[j], line[j + 1], line[j + 2]];
      if (c.grid[a] !== c.grid[b] || c.grid[b] !== c.grid[d] || k[b] === 1) continue;
      const cells = [a, d].filter((x) => k[x] === UNK);
      if (cells.length) return { tech: 'ht-triple', v: 1, cells, focus: [a, b, d] };
    }
  }
  return null;
};

const tSandwich: Tech = (c, k) => {
  for (const line of c.lines) {
    for (let j = 0; j + 2 < line.length; j++) {
      const [a, b, d] = [line[j], line[j + 1], line[j + 2]];
      if (k[b] !== UNK || c.grid[a] !== c.grid[d] || c.grid[b] === c.grid[a]) continue;
      return { tech: 'ht-sandwich', v: 0, cells: [b], focus: [a, d] };
    }
  }
  return null;
};

const tPair: Tech = (c, k) => {
  for (const line of c.lines) {
    for (let j = 0; j + 1 < line.length; j++) {
      const a = line[j], b = line[j + 1];
      if (c.grid[a] !== c.grid[b] || k[a] === 1 || k[b] === 1) continue;
      const cells = line.filter((x) => x !== a && x !== b && c.grid[x] === c.grid[a] && k[x] === UNK);
      if (cells.length) return { tech: 'ht-pair', v: 1, cells, focus: [a, b] };
    }
  }
  return null;
};

const tIsolate: Tech = (c, k) => {
  for (let x = 0; x < c.N; x++) {
    if (k[x] !== UNK) continue;
    for (const y of c.nb[x]) {
      if (k[y] === 1) continue;
      if (c.nb[y].every((z) => z === x || k[z] === 1)) return { tech: 'ht-isolate', v: 0, cells: [x], focus: [y] };
    }
  }
  return null;
};

const tCut: Tech = (c, k) => {
  const whites: number[] = [];
  for (let i = 0; i < c.N; i++) if (k[i] === 0) whites.push(i);
  if (!whites.length) return null;
  const seen = new Int32Array(c.N);
  let mark = 0;
  const q: number[] = [];
  for (let x = 0; x < c.N; x++) {
    if (k[x] !== UNK) continue;
    let open = 0;
    for (const y of c.nb[x]) if (k[y] !== 1) open++;
    if (open < 2) continue;
    // x 를 칠하면 이웃은 흰 칸이 된다: 이웃과 기존 흰 칸이 모두 이어져 있어야 한다
    const need = whites.concat(c.nb[x].filter((y) => k[y] !== 1));
    mark++;
    const s = need[0] === x ? need[1] : need[0];
    q.length = 0;
    q.push(s);
    seen[s] = mark;
    for (let qi = 0; qi < q.length; qi++) for (const y of c.nb[q[qi]]) if (y !== x && seen[y] !== mark && k[y] !== 1) { seen[y] = mark; q.push(y); }
    if (need.some((y) => y !== x && seen[y] !== mark)) return { tech: 'ht-cut', v: 0, cells: [x], focus: c.nb[x].filter((y) => k[y] !== 1) };
  }
  return null;
};

function propagate(c: Ctx, k: Known, maxLevel: number): Reason | null {
  for (let it = 0; it < 2 * c.N + 4; it++) {
    const r = contradiction(c, k);
    if (r) return r;
    const s = findStep(c, k, maxLevel);
    if (!s) return null;
    for (const x of s.cells) k[x] = s.v;
  }
  return contradiction(c, k);
}

const tAssume: Tech = (c, k) => {
  const cands: number[] = [];
  for (let x = 0; x < c.N; x++) if (k[x] === UNK) cands.push(x);
  for (const lv of [2, 3]) {
    for (const x of cands) {
      for (const v of [1, 0] as const) {
        const k2 = k.slice() as Known;
        k2[x] = v;
        const reason = propagate(c, k2, lv);
        if (reason) return { tech: 'ht-assume', v: v === 1 ? 0 : 1, cells: [x], focus: [], reason };
      }
    }
  }
  return null;
};

const ORDER: [TechId, Tech][] = [
  ['ht-neighbor', tNeighbor],
  ['ht-dup', tDup],
  ['ht-triple', tTriple],
  ['ht-sandwich', tSandwich],
  ['ht-pair', tPair],
  ['ht-isolate', tIsolate],
  ['ht-cut', tCut],
  ['ht-assume', tAssume],
];
/** 기법 하나씩 (테스트용) */
export const TECHS = Object.fromEntries(ORDER) as Record<TechId, Tech>;

export function findStep(c: Ctx, k: Known, maxLevel = 4): Step | null {
  for (const [id, fn] of ORDER) {
    if (TECH_LEVEL[id] > maxLevel) break;
    const s = fn(c, k);
    if (s) return s;
  }
  return null;
}

export interface SolveResult {
  k: Known;
  steps: Step[];
  solved: boolean;
}
export function logicSolve(p: HitoriPuzzle, start?: Known, maxLevel = 4): SolveResult {
  const c = ctxOf(p);
  const k = start ? (start.slice() as Known) : initKnown(c);
  const steps: Step[] = [];
  for (;;) {
    const s = findStep(c, k, maxLevel);
    if (!s) break;
    steps.push(s);
    for (const x of s.cells) k[x] = s.v;
  }
  return { k, steps, solved: !k.includes(UNK) && !contradiction(c, k) };
}

const WEIGHT = { 1: 1, 2: 4, 3: 12, 4: 40 } as const;
export const BIG_BOARD = 12;
export const MANY_P3 = 6;
export function gradeHitori(p: HitoriPuzzle): GradeResult | null {
  if (!wellFormed(p)) return null;
  const res = logicSolve(p);
  if (!res.solved) return null;
  const counts: Record<string, number> = {};
  let max = 1, score = 0;
  for (const s of res.steps) {
    counts[s.tech] = (counts[s.tech] ?? 0) + 1;
    max = Math.max(max, TECH_LEVEL[s.tech]);
    score += WEIGHT[TECH_LEVEL[s.tech]];
  }
  let hardest: TechId = 'ht-neighbor';
  let best = -1;
  for (const [id] of ORDER) {
    if (TECH_LEVEL[id] !== max || !counts[id]) continue;
    if (counts[id] > best) { best = counts[id]; hardest = id; }
  }
  // 큰 판(12×12)에서 P3 기법이 여러 번 꼭 필요하면 R4 로 본다 (라운드 기준의 예외 조항)
  const p3 = res.steps.filter((s) => TECH_LEVEL[s.tech] === 3).length;
  const tier = (max === 3 && p.n >= BIG_BOARD && p3 >= MANY_P3 ? 4 : max) as Round;
  return { tier, hardest, techniqueCounts: counts, score };
}

// ── 전수 탐색 ────────────────────────────────
/** 칠한 칸 옆 → 흰 칸, 흰 칸과 같은 숫자 → 칠한 칸 을 끝까지 적용. 모순이면 false */
function quickProp(c: Ctx, k: Known, start: number[]): boolean {
  const q = start.slice();
  while (q.length) {
    const x = q.pop()!;
    if (k[x] === 1) {
      for (const y of c.nb[x]) {
        if (k[y] === 1) return false;
        if (k[y] === UNK) { k[y] = 0; q.push(y); }
      }
    } else if (k[x] === 0) {
      for (const y of c.same[x]) {
        if (k[y] === 0) return false;
        if (k[y] === UNK) { k[y] = 1; q.push(y); }
      }
    }
  }
  return true;
}

/** 칸 나누기 + 단순 전파(건전함) + 연결성 가지치기로 해를 limit 개까지 센다 */
export function countHitori(p: HitoriPuzzle, limit: number, start?: Known): number {
  if (!wellFormed(p)) return 0;
  const c = ctxOf(p);
  let found = 0;
  const dfs = (k: Known) => {
    if (contradiction(c, k)) return;
    let pick = -1, best = -1;
    for (let x = 0; x < c.N; x++) {
      if (k[x] !== UNK) continue;
      let score = 0;
      for (const y of c.same[x]) if (k[y] !== 1) score++;
      if (score > best) { best = score; pick = x; }
    }
    if (pick < 0) { found++; return; }
    for (const v of [1, 0] as const) {
      const k2 = k.slice() as Known;
      k2[pick] = v;
      if (quickProp(c, k2, [pick])) dfs(k2);
      if (found >= limit) return;
    }
  };
  const k0 = start ? (start.slice() as Known) : initKnown(c);
  const all: number[] = [];
  for (let i = 0; i < c.N; i++) if (k0[i] !== UNK) all.push(i);
  if (quickProp(c, k0, all)) dfs(k0);
  return found;
}

export function isHitoriSolution(p: HitoriPuzzle, s: unknown): boolean {
  if (!wellFormed(p) || !Array.isArray(s) || s.length !== p.n * p.n) return false;
  if (!s.every((v) => v === 0 || v === 1)) return false;
  const c = ctxOf(p);
  const k = Int8Array.from(s as number[]);
  for (let i = 0; i < c.N; i++) if (!c.same[i].length && k[i] === 1) return false;
  return contradiction(c, k) === null;
}

export const cellName = (n: number, i: number) => `${Math.floor(i / n) + 1}행 ${(i % n) + 1}열`;
