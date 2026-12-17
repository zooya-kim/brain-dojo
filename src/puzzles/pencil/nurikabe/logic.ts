/**
 * 누리카베 논리: 사람 기법 솔버(등급·힌트), 모순 검사, 전수 탐색(유일해 검사).
 *
 * 칸 상태(Known): -1 모름, 0 섬(흰 칸), 1 바다(칠한 칸). 숫자 칸은 처음부터 0.
 *
 * 기법 (쉬운 것부터 차례로 시도하고, 처음 찾은 한 수를 적용한다):
 *   P1 nk-complete  완성된 섬 닫기      섬이 숫자만큼 찼으면 둘레는 바다
 *   P1 nk-between   두 섬 사이          서로 다른 숫자 섬 두 개에 닿는 칸은 바다
 *   P1 nk-pool      2×2 금지            2×2에서 세 칸이 바다면 남은 칸은 섬
 *   P1 nk-exit      섬 출구 하나        덜 자란 섬(또는 숫자 없는 흰 칸 무리)이 나갈 칸이 하나뿐이면 섬
 *   P1 nk-far       먼 칸은 바다        모든 덜 자란 섬에서 가로·세로 거리로 남은 칸 수보다 먼 칸은 바다
 *   P2 nk-unreach   닿을 수 없는 칸     어느 섬도 남은 칸 수로 닿을 수 없는 칸은 바다
 *   P2 nk-sea-exit  바다 출구 하나      바다 조각이 나갈 칸이 하나뿐이면 바다
 *   P2 nk-two-ways  한 칸 남은 섬       한 칸 남은 섬의 후보가 하나뿐이면 섬, 모든 후보에 닿는 칸은 바다
 *   P3 nk-enum      섬 모양 따지기      섬이 완성될 수 있는 모든 모양을 나열해 공통 칸·공통 둘레·아무 섬도 못 오는 칸
 *   P3 nk-sea-cut   바다 끊김 방지      흰 칸이 되면 바다가 둘로 끊기는 칸은 바다
 *   P4 nk-assume    가정·모순          한 칸을 가정하고 P1~P3로 이어 가 모순이면 반대
 */
import type { GradeResult, Round } from '../../../core/types';
import type { NuriPuzzle } from './types';

export type Known = Int8Array;
export const UNK = -1;

export interface Ctx {
  w: number;
  h: number;
  n: number;
  clues: number[];
  nb: number[][];
  totalWhite: number;
  totalSea: number;
}

const CTX = new WeakMap<NuriPuzzle, Ctx>();
export function ctxOf(p: NuriPuzzle): Ctx {
  const hit = CTX.get(p);
  if (hit) return hit;
  const { w, h } = p;
  const n = w * h;
  const nb: number[][] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / w), c = i % w;
    const a: number[] = [];
    if (r > 0) a.push(i - w);
    if (c > 0) a.push(i - 1);
    if (c < w - 1) a.push(i + 1);
    if (r < h - 1) a.push(i + w);
    nb.push(a);
  }
  const totalWhite = p.clues.reduce((s, v) => s + v, 0);
  const ctx: Ctx = { w, h, n, clues: p.clues, nb, totalWhite, totalSea: n - totalWhite };
  CTX.set(p, ctx);
  return ctx;
}

export function wellFormed(p: NuriPuzzle): boolean {
  return !!p && Number.isInteger(p.w) && Number.isInteger(p.h) && p.w >= 2 && p.h >= 2 && p.w <= 20 && p.h <= 20 &&
    Array.isArray(p.clues) && p.clues.length === p.w * p.h &&
    p.clues.every((v) => Number.isInteger(v) && v >= 0 && v <= p.w * p.h) && p.clues.some((v) => v > 0);
}

export function initKnown(c: Ctx): Known {
  const k = new Int8Array(c.n).fill(UNK);
  for (let i = 0; i < c.n; i++) if (c.clues[i] > 0) k[i] = 0;
  return k;
}

// ── 흰 칸 무리 ─────────────────────────────────
export interface Comp {
  cells: number[];
  /** 숫자 값 (숫자가 정확히 하나일 때), 없으면 0 */
  clue: number;
  clueCell: number;
  /** 무리 안 숫자 개수 */
  clues: number;
}
export interface WInfo {
  comp: Int32Array;
  comps: Comp[];
}

export function whiteComps(c: Ctx, k: Known): WInfo {
  const comp = new Int32Array(c.n).fill(-1);
  const comps: Comp[] = [];
  const stack: number[] = [];
  for (let s = 0; s < c.n; s++) {
    if (k[s] !== 0 || comp[s] >= 0) continue;
    const id = comps.length;
    const cells: number[] = [];
    let clue = 0, clueCell = -1, clues = 0;
    comp[s] = id;
    stack.push(s);
    while (stack.length) {
      const x = stack.pop()!;
      cells.push(x);
      if (c.clues[x] > 0) { clues++; clue = c.clues[x]; clueCell = x; }
      for (const y of c.nb[x]) if (k[y] === 0 && comp[y] < 0) { comp[y] = id; stack.push(y); }
    }
    cells.sort((a, b) => a - b);
    comps.push({ cells, clue: clues === 1 ? clue : 0, clueCell, clues });
  }
  return { comp, comps };
}

/** y 가 섬 ci 가 아닌 다른 숫자 섬에 맞닿아 있는가 */
function touchesOtherIsland(c: Ctx, wi: WInfo, y: number, ci: number): boolean {
  for (const z of c.nb[y]) {
    const cz = wi.comp[z];
    if (cz >= 0 && cz !== ci && wi.comps[cz].clues > 0) return true;
  }
  return false;
}
/** y 가 섬 ci 가 아닌 흰 칸(다른 섬·숫자 없는 무리)에 맞닿아 있는가 */
function touchesOtherWhite(c: Ctx, wi: WInfo, y: number, ci: number): boolean {
  for (const z of c.nb[y]) {
    const cz = wi.comp[z];
    if (cz >= 0 && cz !== ci) return true;
  }
  return false;
}

const incomplete = (cp: Comp) => cp.clues === 1 && cp.cells.length < cp.clue;

/** 섬 ci 가 남은 칸 수 안에 닿을 수 있는 칸을 out 에 표시. 닿는 칸 수를 돌려준다. */
function islandReach(c: Ctx, k: Known, wi: WInfo, ci: number, out: Uint8Array, dist: Int32Array): number {
  const cp = wi.comps[ci];
  const r = cp.clue - cp.cells.length;
  if (r <= 0) return 0;
  dist.fill(-1);
  const q = cp.cells.slice();
  for (const x of q) dist[x] = 0;
  let cnt = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const x = q[qi];
    if (dist[x] >= r) continue;
    for (const y of c.nb[x]) {
      if (dist[y] >= 0 || k[y] === 1) continue;
      if (k[y] === 0) {
        if (wi.comps[wi.comp[y]].clues > 0) continue;
      } else if (touchesOtherIsland(c, wi, y, ci)) continue;
      dist[y] = dist[x] + 1;
      out[y] = 1;
      cnt++;
      q.push(y);
    }
  }
  return cnt;
}

interface ReachRes {
  reach: Uint8Array;
  /** 숫자만큼 자랄 수 없는 섬 (없으면 -1) */
  short: number;
}
function reachAll(c: Ctx, k: Known, wi: WInfo): ReachRes {
  const reach = new Uint8Array(c.n);
  const dist = new Int32Array(c.n);
  let short = -1;
  wi.comps.forEach((cp, ci) => {
    if (!incomplete(cp)) return;
    const cnt = islandReach(c, k, wi, ci, reach, dist);
    if (cnt < cp.clue - cp.cells.length && short < 0) short = ci;
  });
  return { reach, short };
}

// ── 모순 ────────────────────────────────────
export type Reason = 'merge' | 'big' | 'short' | 'orphan' | 'pool' | 'split' | 'white' | 'sea';
export const REASON_KO: Record<Reason, string> = {
  merge: '숫자 두 개가 한 섬으로 합쳐져요',
  big: '섬이 숫자보다 커져요',
  short: '숫자만큼 자랄 수 없는 섬이 생겨요',
  orphan: '어느 숫자와도 이어질 수 없는 흰 칸이 생겨요',
  pool: '2×2 바다가 생겨요',
  split: '바다가 둘로 끊어져요',
  white: '흰 칸이 숫자 합보다 많아져요',
  sea: '바다 칸이 너무 많아져요',
};

export function contradiction(c: Ctx, k: Known, wi: WInfo = whiteComps(c, k)): Reason | null {
  let whites = 0, seas = 0, firstSea = -1;
  for (let i = 0; i < c.n; i++) {
    if (k[i] === 0) whites++;
    else if (k[i] === 1) { seas++; if (firstSea < 0) firstSea = i; }
  }
  if (whites > c.totalWhite) return 'white';
  if (seas > c.totalSea) return 'sea';
  for (const cp of wi.comps) {
    if (cp.clues >= 2) return 'merge';
    if (cp.clues === 1 && cp.cells.length > cp.clue) return 'big';
  }
  const { w, h } = c;
  for (let r = 0; r < h - 1; r++) {
    for (let col = 0; col < w - 1; col++) {
      const i = r * w + col;
      if (k[i] === 1 && k[i + 1] === 1 && k[i + w] === 1 && k[i + w + 1] === 1) return 'pool';
    }
  }
  const R = reachAll(c, k, wi);
  if (R.short >= 0) return 'short';
  for (const cp of wi.comps) if (cp.clues === 0 && cp.cells.some((x) => !R.reach[x])) return 'orphan';
  if (firstSea >= 0) {
    const seen = new Uint8Array(c.n);
    const q = [firstSea];
    seen[firstSea] = 1;
    let gotSea = 0;
    for (let qi = 0; qi < q.length; qi++) {
      const x = q[qi];
      if (k[x] === 1) gotSea++;
      for (const y of c.nb[x]) if (!seen[y] && k[y] !== 0) { seen[y] = 1; q.push(y); }
    }
    if (gotSea < seas || q.length < c.totalSea) return 'split';
  }
  return null;
}

// ── 기법 ────────────────────────────────────
export type TechId =
  | 'nk-complete' | 'nk-between' | 'nk-pool' | 'nk-exit' | 'nk-far'
  | 'nk-unreach' | 'nk-sea-exit' | 'nk-two-ways'
  | 'nk-enum' | 'nk-sea-cut'
  | 'nk-assume';

export const TECH_LEVEL: Record<TechId, 1 | 2 | 3 | 4> = {
  'nk-complete': 1, 'nk-between': 1, 'nk-pool': 1, 'nk-exit': 1, 'nk-far': 1,
  'nk-unreach': 2, 'nk-sea-exit': 2, 'nk-two-ways': 2,
  'nk-enum': 3, 'nk-sea-cut': 3,
  'nk-assume': 4,
};
export const TECH_NAME: Record<TechId, string> = {
  'nk-complete': '완성된 섬 닫기',
  'nk-between': '두 섬 사이',
  'nk-pool': '2×2 바다 금지',
  'nk-exit': '섬 출구 하나',
  'nk-far': '먼 칸은 바다',
  'nk-unreach': '닿을 수 없는 칸',
  'nk-sea-exit': '바다 출구 하나',
  'nk-two-ways': '한 칸 남은 섬',
  'nk-enum': '섬 모양 따지기',
  'nk-sea-cut': '바다 끊김 방지',
  'nk-assume': '가정·모순',
};

export interface Step {
  tech: TechId;
  /** 정해지는 값: 0 섬, 1 바다 */
  v: 0 | 1;
  cells: number[];
  /** 근거가 되는 칸 */
  focus: number[];
  clue?: number;
  clue2?: number;
  variant?: string;
  count?: number;
  reason?: Reason;
  /** 한 칸 남은 섬의 후보 칸 */
  alt?: number[];
  /** 기법이 모순을 찾음 (가정 중에만) */
  bad?: Reason;
}

export type Tech = (c: Ctx, k: Known, wi: WInfo) => Step | null;

const uniqPush = (arr: number[], x: number) => { if (!arr.includes(x)) arr.push(x); };

const tComplete: Tech = (c, k, wi) => {
  for (const cp of wi.comps) {
    if (cp.clues !== 1 || cp.cells.length !== cp.clue) continue;
    const cells: number[] = [];
    for (const x of cp.cells) for (const y of c.nb[x]) if (k[y] === UNK) uniqPush(cells, y);
    if (cells.length) return { tech: 'nk-complete', v: 1, cells: cells.sort((a, b) => a - b), focus: cp.cells, clue: cp.clueCell };
  }
  return null;
};

const tBetween: Tech = (c, k, wi) => {
  for (let x = 0; x < c.n; x++) {
    if (k[x] !== UNK) continue;
    const ids: number[] = [];
    for (const y of c.nb[x]) {
      const cy = wi.comp[y];
      if (cy >= 0 && wi.comps[cy].clues > 0) uniqPush(ids, cy);
    }
    if (ids.length >= 2) {
      const a = wi.comps[ids[0]], b = wi.comps[ids[1]];
      return { tech: 'nk-between', v: 1, cells: [x], focus: [...a.cells, ...b.cells], clue: a.clueCell, clue2: b.clueCell };
    }
  }
  return null;
};

const tPool: Tech = (c, k) => {
  const { w, h } = c;
  for (let r = 0; r < h - 1; r++) {
    for (let col = 0; col < w - 1; col++) {
      const i = r * w + col;
      const blk = [i, i + 1, i + w, i + w + 1];
      let sea = 0, unk = -1, nUnk = 0;
      for (const x of blk) {
        if (k[x] === 1) sea++;
        else if (k[x] === UNK) { nUnk++; unk = x; }
      }
      if (sea === 3 && nUnk === 1) return { tech: 'nk-pool', v: 0, cells: [unk], focus: blk.filter((x) => x !== unk) };
    }
  }
  return null;
};

const tExit: Tech = (c, k, wi) => {
  for (let ci = 0; ci < wi.comps.length; ci++) {
    const cp = wi.comps[ci];
    if (cp.clues > 1) continue;
    if (cp.clues === 1 && cp.cells.length >= cp.clue) continue;
    const exits: number[] = [];
    for (const x of cp.cells) {
      for (const y of c.nb[x]) {
        if (k[y] !== UNK) continue;
        if (cp.clues === 1 && touchesOtherIsland(c, wi, y, ci)) continue;
        uniqPush(exits, y);
      }
    }
    if (exits.length === 1) {
      return {
        tech: 'nk-exit', v: 0, cells: exits, focus: cp.cells,
        clue: cp.clues ? cp.clueCell : undefined, variant: cp.clues ? 'island' : 'orphan',
        count: cp.clues ? cp.clue - cp.cells.length : undefined,
      };
    }
  }
  return null;
};

/** 거리만 보는 단순한 판단: 모든 덜 자란 섬에서 (가로+세로 칸 수로) 남은 칸 수보다 먼 칸은 바다 */
const tFar: Tech = (c, k, wi) => {
  const isl = wi.comps.filter(incomplete);
  const cells: number[] = [];
  for (let x = 0; x < c.n; x++) {
    if (k[x] !== UNK) continue;
    const r = Math.floor(x / c.w), col = x % c.w;
    let near = false;
    for (const cp of isl) {
      const left = cp.clue - cp.cells.length;
      for (const y of cp.cells) {
        if (Math.abs(Math.floor(y / c.w) - r) + Math.abs((y % c.w) - col) <= left) { near = true; break; }
      }
      if (near) break;
    }
    if (!near) cells.push(x);
  }
  return cells.length ? { tech: 'nk-far', v: 1, cells, focus: [] } : null;
};

const tUnreach: Tech = (c, k, wi) => {
  const R = reachAll(c, k, wi);
  const cells: number[] = [];
  for (let x = 0; x < c.n; x++) if (k[x] === UNK && !R.reach[x]) cells.push(x);
  return cells.length ? { tech: 'nk-unreach', v: 1, cells, focus: [] } : null;
};

function seaComps(c: Ctx, k: Known): number[][] {
  const seen = new Uint8Array(c.n);
  const out: number[][] = [];
  for (let s = 0; s < c.n; s++) {
    if (k[s] !== 1 || seen[s]) continue;
    const cells = [s];
    seen[s] = 1;
    for (let qi = 0; qi < cells.length; qi++) {
      for (const y of c.nb[cells[qi]]) if (k[y] === 1 && !seen[y]) { seen[y] = 1; cells.push(y); }
    }
    out.push(cells.sort((a, b) => a - b));
  }
  return out;
}

const tSeaExit: Tech = (c, k) => {
  for (const cells of seaComps(c, k)) {
    if (cells.length >= c.totalSea) continue;
    const exits: number[] = [];
    for (const x of cells) for (const y of c.nb[x]) if (k[y] === UNK) { uniqPush(exits, y); }
    if (exits.length === 1) return { tech: 'nk-sea-exit', v: 1, cells: exits, focus: cells };
  }
  return null;
};

const tTwoWays: Tech = (c, k, wi) => {
  for (let ci = 0; ci < wi.comps.length; ci++) {
    const cp = wi.comps[ci];
    if (cp.clues !== 1 || cp.clue - cp.cells.length !== 1) continue;
    const cand: number[] = [];
    for (const x of cp.cells) {
      for (const y of c.nb[x]) if (k[y] === UNK && !touchesOtherWhite(c, wi, y, ci)) uniqPush(cand, y);
    }
    cand.sort((a, b) => a - b);
    if (cand.length === 1) return { tech: 'nk-two-ways', v: 0, cells: cand, focus: cp.cells, clue: cp.clueCell, variant: 'single' };
    if (cand.length < 2) continue;
    const common: number[] = [];
    for (const y of c.nb[cand[0]]) {
      if (k[y] !== UNK || cand.includes(y)) continue;
      if (cand.every((z) => c.nb[z].includes(y))) common.push(y);
    }
    if (common.length) return { tech: 'nk-two-ways', v: 1, cells: common, focus: [...cp.cells, ...cand], clue: cp.clueCell, variant: 'common', alt: cand };
  }
  return null;
};

// 섬 모양 나열 (Redelmeier 방식: 같은 모양을 두 번 세지 않는다)
const ENUM_LIMIT = 800;
const NODE_LIMIT = 12000;
/** 가정 중에는 나열 한도를 줄인다 (속도) */
let enumScale = 1;
interface EnumRes {
  ok: boolean;
  total: number;
  inCount: Int32Array;
  adjCount: Int32Array;
}
function enumIsland(c: Ctx, k: Known, wi: WInfo, ci: number): EnumRes {
  const cp = wi.comps[ci];
  const target = cp.clue;
  const n = c.n;
  const inSet = new Uint8Array(n);
  const seen = new Uint8Array(n);
  const inCount = new Int32Array(n);
  const adjCount = new Int32Array(n);
  const stamp = new Int32Array(n);
  let stampId = 0;
  for (const x of cp.cells) { inSet[x] = 1; seen[x] = 1; }
  const allowed = (y: number) => {
    if (k[y] === UNK) return !touchesOtherIsland(c, wi, y, ci);
    return k[y] === 0 && wi.comp[y] !== ci && wi.comps[wi.comp[y]].clues === 0;
  };
  const cur: number[] = [];
  let size = cp.cells.length, nodes = 0, total = 0, ok = true;
  const nbrs: number[] = [];
  const record = () => {
    stampId++;
    nbrs.length = 0;
    const all = cp.cells.concat(cur);
    for (const x of all) {
      for (const y of c.nb[x]) {
        if (inSet[y] || stamp[y] === stampId) continue;
        stamp[y] = stampId;
        if (k[y] === 0) return; // 다른 흰 칸에 붙으면 섬이 더 커진다
        nbrs.push(y);
      }
    }
    // 둘레를 바다로 칠했을 때 2×2 바다가 생기면 안 된다
    const sea = (z: number) => k[z] === 1 || (stamp[z] === stampId && !inSet[z]);
    for (const y of nbrs) {
      const r = Math.floor(y / c.w), col = y % c.w;
      for (const [dr, dc] of [[0, 0], [0, -1], [-1, 0], [-1, -1]]) {
        const r0 = r + dr, c0 = col + dc;
        if (r0 < 0 || c0 < 0 || r0 >= c.h - 1 || c0 >= c.w - 1) continue;
        const i = r0 * c.w + c0;
        if (sea(i) && sea(i + 1) && sea(i + c.w) && sea(i + c.w + 1)) return;
      }
    }
    total++;
    for (const x of cur) inCount[x]++;
    for (const y of nbrs) adjCount[y]++;
    if (total > ENUM_LIMIT * enumScale) ok = false;
  };
  const rec = (untried: number[]) => {
    if (!ok) return;
    if (size === target) { record(); return; }
    const list = untried.slice();
    while (list.length) {
      if (++nodes > NODE_LIMIT * enumScale) { ok = false; return; }
      const x = list.pop()!;
      inSet[x] = 1; size++; cur.push(x);
      const added: number[] = [];
      for (const y of c.nb[x]) if (!seen[y] && allowed(y)) { seen[y] = 1; added.push(y); }
      rec(list.concat(added));
      for (const y of added) seen[y] = 0;
      inSet[x] = 0; size--; cur.pop();
      if (!ok) return;
    }
  };
  const start: number[] = [];
  for (const x of cp.cells) for (const y of c.nb[x]) if (!seen[y] && allowed(y)) { seen[y] = 1; start.push(y); }
  rec(start);
  return { ok, total, inCount, adjCount };
}

const tEnum: Tech = (c, k, wi) => {
  const covered = new Uint8Array(c.n);
  const dist = new Int32Array(c.n);
  for (let ci = 0; ci < wi.comps.length; ci++) {
    const cp = wi.comps[ci];
    if (!incomplete(cp)) continue;
    const e = enumIsland(c, k, wi, ci);
    if (!e.ok) { islandReach(c, k, wi, ci, covered, dist); continue; }
    if (e.total === 0) return { tech: 'nk-enum', v: 1, cells: [], focus: cp.cells, bad: 'short' };
    const inAll: number[] = [], adjAll: number[] = [];
    for (let x = 0; x < c.n; x++) {
      if (e.inCount[x] > 0) covered[x] = 1;
      if (k[x] !== UNK) continue;
      if (e.inCount[x] === e.total) inAll.push(x);
      if (e.adjCount[x] === e.total) adjAll.push(x);
    }
    if (inAll.length) return { tech: 'nk-enum', v: 0, cells: inAll, focus: cp.cells, clue: cp.clueCell, variant: 'in', count: e.total };
    if (adjAll.length) return { tech: 'nk-enum', v: 1, cells: adjAll, focus: cp.cells, clue: cp.clueCell, variant: 'adj', count: e.total };
  }
  for (const o of wi.comps) if (o.clues === 0 && o.cells.some((x) => !covered[x])) return { tech: 'nk-enum', v: 1, cells: [], focus: o.cells, bad: 'orphan' };
  const rest: number[] = [];
  for (let x = 0; x < c.n; x++) if (k[x] === UNK && !covered[x]) rest.push(x);
  if (rest.length) return { tech: 'nk-enum', v: 1, cells: rest, focus: [], variant: 'none' };
  return null;
};

const tSeaCut: Tech = (c, k) => {
  const seas: number[] = [];
  for (let i = 0; i < c.n; i++) if (k[i] === 1) seas.push(i);
  if (seas.length < 2) return null;
  const seen = new Int32Array(c.n);
  let mark = 0;
  const q: number[] = [];
  for (let x = 0; x < c.n; x++) {
    if (k[x] !== UNK) continue;
    let around = 0;
    for (const y of c.nb[x]) if (k[y] !== 0) around++;
    if (around < 2) continue;
    mark++;
    const s = seas[0];
    q.length = 0;
    q.push(s);
    seen[s] = mark;
    let got = 0;
    for (let qi = 0; qi < q.length; qi++) {
      const z = q[qi];
      if (k[z] === 1) got++;
      for (const y of c.nb[z]) if (y !== x && seen[y] !== mark && k[y] !== 0) { seen[y] = mark; q.push(y); }
    }
    if (got < seas.length) return { tech: 'nk-sea-cut', v: 1, cells: [x], focus: [] };
  }
  return null;
};

function propagate(c: Ctx, k: Known, maxLevel: number): Reason | null {
  for (let it = 0; it < 4 * c.n; it++) {
    const wi = whiteComps(c, k);
    const r = contradiction(c, k, wi);
    if (r) return r;
    const s = findStep(c, k, wi, maxLevel);
    if (!s) return null;
    if (s.bad) return s.bad;
    for (const x of s.cells) k[x] = s.v;
  }
  return null;
}

const tAssume: Tech = (c, k) => {
  // 이미 정해진 칸 옆의 모르는 칸만 가정해 본다 (사람이 실제로 시도하는 곳)
  const cands: number[] = [];
  for (let x = 0; x < c.n; x++) if (k[x] === UNK && c.nb[x].some((y) => k[y] !== UNK)) cands.push(x);
  const saved = enumScale;
  enumScale = 0.25;
  try {
    for (const lv of [2, 3]) {
      for (const x of cands) {
        for (const v of [1, 0] as const) {
          const k2 = k.slice() as Known;
          k2[x] = v;
          const reason = propagate(c, k2, lv);
          if (reason) return { tech: 'nk-assume', v: v === 1 ? 0 : 1, cells: [x], focus: [], reason };
        }
      }
    }
  } finally {
    enumScale = saved;
  }
  return null;
};

const ORDER: [TechId, Tech][] = [
  ['nk-complete', tComplete],
  ['nk-between', tBetween],
  ['nk-pool', tPool],
  ['nk-exit', tExit],
  ['nk-far', tFar],
  ['nk-unreach', tUnreach],
  ['nk-sea-exit', tSeaExit],
  ['nk-two-ways', tTwoWays],
  ['nk-enum', tEnum],
  ['nk-sea-cut', tSeaCut],
  ['nk-assume', tAssume],
];

/** 기법 하나씩 (테스트용) */
export const TECHS = Object.fromEntries(ORDER) as Record<TechId, Tech>;

export function findStep(c: Ctx, k: Known, wi: WInfo = whiteComps(c, k), maxLevel = 4): Step | null {
  for (const [id, fn] of ORDER) {
    if (TECH_LEVEL[id] > maxLevel) break;
    const s = fn(c, k, wi);
    if (s) return s;
  }
  return null;
}

export interface SolveResult {
  k: Known;
  steps: Step[];
  solved: boolean;
}
export function logicSolve(p: NuriPuzzle, start?: Known, maxLevel = 4): SolveResult {
  const c = ctxOf(p);
  const k = start ? (start.slice() as Known) : initKnown(c);
  const steps: Step[] = [];
  for (;;) {
    const s = findStep(c, k, whiteComps(c, k), maxLevel);
    if (!s || s.bad) break;
    steps.push(s);
    for (const x of s.cells) k[x] = s.v;
  }
  return { k, steps, solved: !k.includes(UNK) && !contradiction(c, k) };
}

const WEIGHT = { 1: 1, 2: 4, 3: 12, 4: 40 } as const;
export function gradeNuri(p: NuriPuzzle): GradeResult | null {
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
  let hardest: TechId = 'nk-complete';
  let best = -1;
  for (const [id] of ORDER) {
    if (TECH_LEVEL[id] !== max || !counts[id]) continue;
    if (counts[id] > best) { best = counts[id]; hardest = id; }
  }
  // 큰 판(12×12 이상)에서 P3 기법이 여러 번 꼭 필요하면 R4 로 본다 (라운드 기준의 예외 조항)
  const p3 = res.steps.filter((s) => TECH_LEVEL[s.tech] === 3).length;
  const tier = (max === 3 && p.w * p.h >= BIG_BOARD && p3 >= MANY_P3 ? 4 : max) as Round;
  return { tier, hardest, techniqueCounts: counts, score };
}
export const BIG_BOARD = 144;
export const MANY_P3 = 6;

// ── 전수 탐색 ────────────────────────────────
export function isValidFull(c: Ctx, k: Known): boolean {
  if (k.includes(UNK)) return false;
  return contradiction(c, k) === null;
}

/** 가지치기(P1·P2 기법, 모두 건전함) + 칸 나누기 전수 탐색으로 해를 limit 개까지 센다 */
export function countNuri(p: NuriPuzzle, limit: number, out?: Known[], start?: Known): number {
  if (!wellFormed(p)) return 0;
  const c = ctxOf(p);
  let found = 0;
  const dfs = (k: Known) => {
    let wi: WInfo;
    for (;;) {
      wi = whiteComps(c, k);
      if (contradiction(c, k, wi)) return;
      const s = findStep(c, k, wi, 2);
      if (!s) break;
      if (s.bad) return;
      for (const x of s.cells) k[x] = s.v;
    }
    let pick = -1;
    for (let x = 0; x < c.n && pick < 0; x++) {
      if (k[x] !== UNK) continue;
      for (const y of c.nb[x]) {
        const cy = wi.comp[y];
        if (cy >= 0 && incomplete(wi.comps[cy])) { pick = x; break; }
      }
    }
    if (pick < 0) pick = k.indexOf(UNK);
    if (pick < 0) {
      if (isValidFull(c, k)) { found++; out?.push(k); }
      return;
    }
    for (const v of [0, 1]) {
      const k2 = k.slice() as Known;
      k2[pick] = v;
      dfs(k2);
      if (found >= limit) return;
    }
  };
  dfs(start ? (start.slice() as Known) : initKnown(c));
  return found;
}

export function isNuriSolution(p: NuriPuzzle, s: unknown): boolean {
  if (!wellFormed(p) || !Array.isArray(s) || s.length !== p.w * p.h) return false;
  if (!s.every((v) => v === 0 || v === 1)) return false;
  const c = ctxOf(p);
  const k = Int8Array.from(s as number[]);
  for (let i = 0; i < c.n; i++) if (c.clues[i] > 0 && k[i] !== 0) return false;
  return isValidFull(c, k);
}

export const cellName = (w: number, i: number) => `${Math.floor(i / w) + 1}행 ${(i % w) + 1}열`;
