/**
 * 브릿지(하시) 판 구조와 솔버.
 * 섬 쌍(pair) = 같은 행/열에서 사이에 다른 섬이 없는 두 섬. 쌍마다 다리 수 범위 [lo, hi] 를 좁혀 간다.
 *
 * 저절로 보이는 사실(기법으로 세지 않음): 다리는 많아야 2개, 놓인 다리를 가로지를 수 없음, 다 찬 섬에는 더 놓을 수 없음.
 * 사람 기법 (항상 쉬운 단계부터):
 *   P1 기본: 다리 수 포화(남은 이웃에 최대로 놓아야 숫자가 참), 하나 남은 이웃
 *   P2 중급: 최소 다리(다른 이웃을 다 채워도 모자라면 이 이웃에 적어도 k개), 1-1·2=2 고립 방지
 *   P3 고급: 닫힌 무리 방지(이 다리를 놓으면 다 찬 섬 무리가 따로 떨어짐), 유일한 출구(무리에서 밖으로 나갈 길이 하나뿐)
 *   P4 가정: 다리 하나를 더 놓는다/안 놓는다고 가정 → P1~P3 전파 → 모순
 */
import { josa } from '../../../core/korean';
import type { BridgesPuzzle } from './types';

export interface Pair {
  a: number;
  b: number;
  horiz: boolean;
  /** 사이 칸 (r*w+c) */
  cells: number[];
  /** 가로지르는 쌍 */
  cross: number[];
}

export interface BGeo {
  w: number;
  h: number;
  n: number;
  need: number[];
  pos: [number, number][];
  pairs: Pair[];
  /** 섬별 쌍 */
  ip: number[][];
  /** 칸 → 섬 번호 (-1 없음) */
  at: Int32Array;
  /** 칸 → 그 칸을 지나는 쌍 */
  cellPairs: number[][];
}

const cache = new Map<string, BGeo>();

export function geoOf(p: BridgesPuzzle): BGeo {
  const key = `${p.w}x${p.h}:${p.islands.map((i) => i.join(',')).join(';')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { w, h } = p;
  const at = new Int32Array(w * h).fill(-1);
  p.islands.forEach(([r, c], i) => (at[r * w + c] = i));
  const pairs: Pair[] = [];
  const ip: number[][] = p.islands.map(() => []);
  const cellPairs: number[][] = Array.from({ length: w * h }, () => []);
  p.islands.forEach(([r, c], i) => {
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const cells: number[] = [];
      let rr = r + dr;
      let cc = c + dc;
      while (rr < h && cc < w && at[rr * w + cc] < 0) {
        cells.push(rr * w + cc);
        rr += dr;
        cc += dc;
      }
      if (rr >= h || cc >= w) continue;
      const j = at[rr * w + cc];
      const id = pairs.length;
      pairs.push({ a: i, b: j, horiz: dr === 0, cells, cross: [] });
      ip[i].push(id);
      ip[j].push(id);
      for (const x of cells) cellPairs[x].push(id);
    }
  });
  for (const list of cellPairs) {
    for (const x of list) for (const y of list) if (x !== y && pairs[x].horiz !== pairs[y].horiz && !pairs[x].cross.includes(y)) pairs[x].cross.push(y);
  }
  const g: BGeo = { w, h, n: p.islands.length, need: p.islands.map((i) => i[2]), pos: p.islands.map(([r, c]) => [r, c]), pairs, ip, at, cellPairs };
  if (cache.size > 300) cache.clear();
  cache.set(key, g);
  return g;
}

export const islandName = (g: BGeo, i: number) => `${g.pos[i][0] + 1}행 ${g.pos[i][1] + 1}열 섬(${g.need[i]})`;
export const pairName = (g: BGeo, p: number) => `${josa(islandName(g, g.pairs[p].a), "과", "와")} ${islandName(g, g.pairs[p].b)} 사이`;
export const other = (g: BGeo, p: number, i: number) => (g.pairs[p].a === i ? g.pairs[p].b : g.pairs[p].a);

// ── 범위 상태 ───────────────────────────────

export interface Range {
  lo: Int8Array;
  hi: Int8Array;
}

export const cloneR = (r: Range): Range => ({ lo: r.lo.slice(), hi: r.hi.slice() });

/** 보이는 사실로 hi 를 줄인다. 모순이면 false */
export function normalize(g: BGeo, r: Range): boolean {
  const { lo, hi } = r;
  for (let changed = true; changed;) {
    changed = false;
    for (let p = 0; p < g.pairs.length; p++) {
      if (hi[p] > 2) { hi[p] = 2; changed = true; }
      if (hi[p] > 0 && g.pairs[p].cross.some((q) => lo[q] > 0)) { hi[p] = 0; changed = true; }
      if (lo[p] > hi[p]) return false;
    }
    for (let i = 0; i < g.n; i++) {
      let L = 0;
      let Hs = 0;
      for (const p of g.ip[i]) { L += lo[p]; Hs += hi[p]; }
      const rem = g.need[i] - L;
      if (rem < 0 || Hs < g.need[i]) return false;
      for (const p of g.ip[i]) {
        if (hi[p] > lo[p] + rem) { hi[p] = lo[p] + rem; changed = true; }
      }
    }
  }
  return true;
}

export const remOf = (g: BGeo, r: Range, i: number) => g.need[i] - g.ip[i].reduce((s, p) => s + r.lo[p], 0);
export const allDone = (g: BGeo, r: Range) => g.pairs.every((_, p) => r.lo[p] === r.hi[p]) && g.need.every((_, i) => remOf(g, r, i) === 0);

/** lo>0 다리로 이어진 무리 번호 */
export function components(g: BGeo, lo: Int8Array, extra = -1): Int32Array {
  const comp = new Int32Array(g.n).fill(-1);
  let id = 0;
  for (let s = 0; s < g.n; s++) {
    if (comp[s] >= 0) continue;
    const st = [s];
    comp[s] = id;
    while (st.length) {
      const i = st.pop()!;
      for (const p of g.ip[i]) {
        if (lo[p] === 0 && p !== extra) continue;
        const j = other(g, p, i);
        if (comp[j] < 0) {
          comp[j] = id;
          st.push(j);
        }
      }
    }
    id++;
  }
  return comp;
}

/** 다리 상태 전체가 연결 조건과 맞는가 (무리가 닫혔는데 전체가 아니면 모순) */
export function connContra(g: BGeo, r: Range): boolean {
  const comp = components(g, r.lo);
  const ncomp = Math.max(...comp) + 1;
  if (ncomp === 1) return false;
  // 무리마다 밖으로 나갈 수 있는 쌍이 하나도 없으면 모순
  const exits = new Int32Array(ncomp);
  for (let p = 0; p < g.pairs.length; p++) {
    const { a, b } = g.pairs[p];
    if (comp[a] !== comp[b] && r.hi[p] > 0) {
      exits[comp[a]]++;
      exits[comp[b]]++;
    }
  }
  return exits.some((x) => x === 0);
}

// ── 사람 기법 ─────────────────────────────────

export type TechId = 'br-sat' | 'br-only' | 'br-min' | 'br-iso' | 'br-close' | 'br-exit' | 'br-assume';

export const TECH: Record<TechId, { level: 1 | 2 | 3 | 4; name: string }> = {
  'br-sat': { level: 1, name: '다리 수 포화' },
  'br-only': { level: 1, name: '하나 남은 이웃' },
  'br-min': { level: 2, name: '최소 다리' },
  'br-iso': { level: 2, name: '1-1·2=2 고립 방지' },
  'br-close': { level: 3, name: '닫힌 무리 방지' },
  'br-exit': { level: 3, name: '유일한 출구' },
  'br-assume': { level: 4, name: '가정과 모순' },
};

export interface Step {
  tech: TechId;
  /** lo: 다리 수를 늘림(보이는 수), hi: 더 놓을 수 없음(보이지 않는 수) */
  kind: 'lo' | 'hi';
  /** [쌍, 새 값] (lo 이면 새 최소, hi 이면 새 최대) */
  sets: [number, number][];
  islands: number[];
  /** 닫힌/열린 무리 */
  group?: number[];
  assume?: { p: number; add: boolean; why: string };
}

function findP1(g: BGeo, r: Range, all: boolean): Step[] {
  const out: Step[] = [];
  for (let i = 0; i < g.n; i++) {
    const open = g.ip[i].filter((p) => r.hi[p] > r.lo[p]);
    if (!open.length) continue;
    const rem = remOf(g, r, i);
    if (rem <= 0) continue;
    const room = open.reduce((s, p) => s + r.hi[p] - r.lo[p], 0);
    // (보이는 사실로 hi ≤ lo + 남은 수 이므로 room ≥ rem. 같으면 남은 자리를 모두 채운다)
    if (room === rem) out.push({ tech: open.length === 1 ? 'br-only' : 'br-sat', kind: 'lo', sets: open.map((p) => [p, r.hi[p]]), islands: [i] });
    if (!all && out.length) return out;
  }
  return out;
}

function findP2(g: BGeo, r: Range): Step | null {
  for (let i = 0; i < g.n; i++) {
    const open = g.ip[i].filter((p) => r.hi[p] > r.lo[p]);
    if (open.length < 2) continue;
    const rem = remOf(g, r, i);
    const room = open.reduce((s, p) => s + r.hi[p] - r.lo[p], 0);
    const sets: [number, number][] = [];
    for (const p of open) {
      const need = rem - (room - (r.hi[p] - r.lo[p]));
      if (need > 0) sets.push([p, r.lo[p] + need]);
    }
    if (sets.length) return { tech: 'br-min', kind: 'lo', sets, islands: [i] };
  }
  if (g.n > 2) {
    for (let p = 0; p < g.pairs.length; p++) {
      const { a, b } = g.pairs[p];
      const k = g.need[a];
      if (k > 2 || g.need[b] !== k || r.hi[p] < k) continue;
      return { tech: 'br-iso', kind: 'hi', sets: [[p, k - 1]], islands: [a, b] };
    }
  }
  return null;
}

function findP3(g: BGeo, r: Range): Step | null {
  const rem = g.need.map((_, i) => remOf(g, r, i));
  // 닫힌 무리 방지: 다리 하나를 더 놓으면 남은 수가 0인 섬만으로 된 무리가 따로 떨어진다
  for (let p = 0; p < g.pairs.length; p++) {
    if (r.hi[p] <= r.lo[p]) continue;
    const { a, b } = g.pairs[p];
    if (rem[a] < 1 || rem[b] < 1) continue;
    const comp = components(g, r.lo, p);
    const id = comp[a];
    const group: number[] = [];
    let closed = true;
    for (let i = 0; i < g.n; i++) {
      if (comp[i] !== id) continue;
      group.push(i);
      const after = rem[i] - (i === a || i === b ? 1 : 0);
      if (after !== 0) closed = false;
    }
    if (!closed || group.length === g.n) continue;
    // 1-1, 2=2 (둘 다 다리가 없던 섬) 은 P2 로 이미 다룬다
    return { tech: 'br-close', kind: 'hi', sets: [[p, r.lo[p]]], islands: [a, b], group };
  }
  // 유일한 출구
  const comp = components(g, r.lo);
  const ncomp = Math.max(...comp) + 1;
  if (ncomp > 1) {
    const exits: number[][] = Array.from({ length: ncomp }, () => []);
    for (let p = 0; p < g.pairs.length; p++) {
      const { a, b } = g.pairs[p];
      if (comp[a] !== comp[b] && r.hi[p] > 0) {
        exits[comp[a]].push(p);
        exits[comp[b]].push(p);
      }
    }
    for (let c = 0; c < ncomp; c++) {
      if (exits[c].length !== 1) continue;
      const p = exits[c][0];
      if (r.lo[p] >= 1) continue;
      const group: number[] = [];
      for (let i = 0; i < g.n; i++) if (comp[i] === c) group.push(i);
      // 섬 하나짜리 무리는 '하나 남은 이웃'과 같으니 여러 섬일 때만
      if (group.length < 2) continue;
      return { tech: 'br-exit', kind: 'lo', sets: [[p, 1]], islands: group, group };
    }
  }
  return null;
}

/** 한 단계 적용. 바뀐 것이 있으면 true */
export function applyStep(r: Range, s: Step): boolean {
  let ch = false;
  for (const [p, v] of s.sets) {
    if (s.kind === 'lo' && r.lo[p] < v) { r.lo[p] = v; ch = true; }
    if (s.kind === 'hi' && r.hi[p] > v) { r.hi[p] = v; ch = true; }
  }
  return ch;
}

/** P1~maxLevel 로 고정점까지 (가정 시험용). 모순이면 이유 문자열 */
function propagateTo(g: BGeo, r: Range, maxLevel: number): string | null {
  for (let guard = 0; guard < 2000; guard++) {
    if (!normalize(g, r)) return 'count';
    if (connContra(g, r)) return 'conn';
    if (allDone(g, r)) return null;
    let steps = findP1(g, r, true);
    if (!steps.length && maxLevel >= 2) {
      const s = findP2(g, r);
      steps = s ? [s] : [];
    }
    if (!steps.length && maxLevel >= 3) {
      const s = findP3(g, r);
      steps = s ? [s] : [];
    }
    if (!steps.length) return null;
    let ch = false;
    for (const s of steps) ch = applyStep(r, s) || ch;
    if (!ch) return null;
  }
  return null;
}

function findP4(g: BGeo, r: Range): Step | null {
  for (let p = 0; p < g.pairs.length; p++) {
    if (r.hi[p] <= r.lo[p]) continue;
    // 하나 더 놓는다고 가정
    const t1 = cloneR(r);
    t1.lo[p]++;
    const f1 = propagateTo(g, t1, 3);
    if (f1) return { tech: 'br-assume', kind: 'hi', sets: [[p, r.lo[p]]], islands: [g.pairs[p].a, g.pairs[p].b], assume: { p, add: true, why: f1 } };
    // 더 놓지 않는다고 가정
    const t2 = cloneR(r);
    t2.hi[p] = r.lo[p];
    const f2 = propagateTo(g, t2, 3);
    if (f2) return { tech: 'br-assume', kind: 'lo', sets: [[p, r.lo[p] + 1]], islands: [g.pairs[p].a, g.pairs[p].b], assume: { p, add: false, why: f2 } };
  }
  return null;
}

export function nextStep(g: BGeo, r: Range, maxLevel = 4): Step | null {
  const s1 = findP1(g, r, false);
  if (s1.length) return s1[0];
  if (maxLevel >= 2) {
    const s = findP2(g, r);
    if (s) return s;
  }
  if (maxLevel >= 3) {
    const s = findP3(g, r);
    if (s) return s;
  }
  return maxLevel >= 4 ? findP4(g, r) : null;
}

export interface SolveResult {
  solved: boolean;
  r: Range;
  counts: Partial<Record<TechId, number>>;
  maxLevel: number;
}

export function initRange(g: BGeo, lo?: number[]): Range {
  return { lo: Int8Array.from(lo ?? g.pairs.map(() => 0)), hi: new Int8Array(g.pairs.length).fill(2) };
}

export function solveHuman(p: BridgesPuzzle, maxLevel = 4): SolveResult {
  const g = geoOf(p);
  const r = initRange(g);
  const counts: Partial<Record<TechId, number>> = {};
  let used = 0;
  const count = (s: Step) => {
    counts[s.tech] = (counts[s.tech] ?? 0) + 1;
    used = Math.max(used, TECH[s.tech].level);
  };
  for (let guard = 0; guard < 5000; guard++) {
    if (!normalize(g, r)) break;
    if (allDone(g, r)) break;
    const p1 = findP1(g, r, true);
    if (p1.length) {
      let ch = false;
      for (const s of p1) if (applyStep(r, s)) { count(s); ch = true; }
      if (ch) continue;
    }
    let s: Step | null = null;
    if (maxLevel >= 2) s = findP2(g, r);
    if (!s && maxLevel >= 3) s = findP3(g, r);
    if (!s && maxLevel >= 4) s = findP4(g, r);
    if (!s || !applyStep(r, s)) break;
    count(s);
  }
  const solved = normalize(g, r) && allDone(g, r) && Math.max(...components(g, r.lo)) === 0;
  return { solved, r, counts, maxLevel: used };
}

// ── 전수 탐색 ───────────────────────────────

export function countSolutionsB(p: BridgesPuzzle, limit: number): number {
  const g = geoOf(p);
  let count = 0;
  const rec = (r: Range): void => {
    if (count >= limit) return;
    // 기본 전파 (포화·최소) + 연결 모순
    for (let guard = 0; guard < 1000; guard++) {
      if (!normalize(g, r) || connContra(g, r)) return;
      const s = findP1(g, r, true);
      let ch = false;
      for (const x of s) ch = applyStep(r, x) || ch;
      if (!ch) {
        const m = findP2(g, r);
        if (!m || m.kind !== 'lo' || !applyStep(r, m)) break;
      }
    }
    if (!normalize(g, r) || connContra(g, r)) return;
    // 가지: 열린 쌍이 가장 적은 섬
    let best = -1;
    let bestOpen = 99;
    for (let i = 0; i < g.n; i++) {
      const open = g.ip[i].filter((q) => r.hi[q] > r.lo[q]).length;
      if (open > 0 && open < bestOpen) {
        bestOpen = open;
        best = i;
      }
    }
    if (best < 0) {
      if (allDone(g, r) && Math.max(...components(g, r.lo)) === 0) count++;
      return;
    }
    const q = g.ip[best].find((x) => r.hi[x] > r.lo[x])!;
    for (let v = r.lo[q]; v <= r.hi[q] && count < limit; v++) {
      const t = cloneR(r);
      t.lo[q] = v;
      t.hi[q] = v;
      rec(t);
    }
  };
  rec(initRange(g));
  return count;
}
