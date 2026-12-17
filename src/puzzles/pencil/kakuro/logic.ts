/**
 * 카쿠로 논리: 합 조합표, 전수 탐색(해 개수), 사람 기법 솔버.
 *
 * 사람 기법 (쉬운 것부터 시도, 등급 = 실제로 필요했던 가장 높은 단계)
 *   P1 기본  kakuro-last-cell     줄의 마지막 칸 (합 − 이미 들어간 숫자)
 *            kakuro-naked-single  후보 하나 (가로·세로 후보가 겹치는 숫자가 하나: 칸 교차)
 *            kakuro-combo         조합 후보 (한 줄의 합·칸 수만으로 가능한 숫자 제한. 예: 2칸 3 = 1+2, 2칸 17 = 8+9)
 *   P2 중급  kakuro-hidden-single 줄 안 숨은 싱글 (남은 조합에 꼭 있는 숫자가 갈 칸이 하나)
 *            kakuro-combo-cross   조합 교차 소거 (칸 후보와 맞지 않는 조합을 지우고 남은 조합으로 제한.
 *                                 빈칸이 셋 이하인 줄은 배치까지 맞춰 봄: "한 칸이 8·9면 다른 칸은 12−8·12−9")
 *   P3 고급  kakuro-naked-pair / kakuro-naked-triple  줄 안 네이키드 페어·트리플
 *            kakuro-region-sum    영역 합 빼기 (닫힌 영역의 가로 합 − 세로 합으로 안쪽·바깥쪽 칸 계산)
 *            kakuro-run-fit       긴 줄 배치 맞추기 (빈칸 4칸 이상 줄에서 조합별 배치를 끝까지 맞춤)
 *   P4 가정  kakuro-assume        한 칸에 후보 하나를 넣어 보고 P1~P3로 따라가 모순이면 지움 (깊이 1)
 */
import { josaD } from '../../../core/korean';
import type { KakuroPuzzle } from './types';

export const bit = (d: number) => 1 << d;
export function popcount(m: number): number {
  let c = 0;
  while (m) { m &= m - 1; c++; }
  return c;
}
export function digitsOf(m: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d);
  return out;
}
export const lowest = (m: number) => {
  for (let d = 1; d <= 9; d++) if (m & bit(d)) return d;
  return 0;
};
export const FULL = 0x3fe;
const maskSum = (m: number) => digitsOf(m).reduce((a, b) => a + b, 0);

/** COMBOS[칸 수][합] = 서로 다른 숫자 묶음(비트마스크) 목록 */
export const COMBOS: number[][][] = (() => {
  const t = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => [] as number[]));
  for (let m = 2; m < 1024; m += 2) t[popcount(m)][maskSum(m)].push(m);
  return t;
})();
export const combosFor = (len: number, sum: number) => (len >= 1 && len <= 9 && sum >= 1 && sum <= 45 ? COMBOS[len][sum] : []);
export const comboText = (m: number) => digitsOf(m).join('+');

export interface Run {
  id: number;
  dir: 'a' | 'd';
  sum: number;
  cells: number[];
  /** 단서가 적힌 검은 칸 */
  clue: number;
}

export interface Ctx {
  p: KakuroPuzzle;
  w: number;
  h: number;
  N: number;
  white: boolean[];
  whites: number[];
  runs: Run[];
  /** 흰칸마다 [가로 줄 id, 세로 줄 id] (없으면 -1) */
  runOf: number[][];
  peers: number[][];
}

const CTX_CACHE = new WeakMap<KakuroPuzzle, Ctx>();

export function makeCtx(p: KakuroPuzzle): Ctx {
  const hit = CTX_CACHE.get(p);
  if (hit) return hit;
  const { w, h } = p, N = w * h;
  const white = p.cells.map((x) => x === 0);
  const whites = white.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  const runs: Run[] = [];
  const runOf = Array.from({ length: N }, () => [-1, -1]);
  for (let c = 0; c < N; c++) {
    const x = p.cells[c];
    if (x === 0) continue;
    const r = Math.floor(c / w), k = c % w;
    const [down, across] = x;
    if (across > 0) {
      const cells: number[] = [];
      for (let kk = k + 1; kk < w && white[r * w + kk]; kk++) cells.push(r * w + kk);
      const id = runs.length;
      runs.push({ id, dir: 'a', sum: across, cells, clue: c });
      for (const q of cells) runOf[q][0] = id;
    }
    if (down > 0) {
      const cells: number[] = [];
      for (let rr = r + 1; rr < h && white[rr * w + k]; rr++) cells.push(rr * w + k);
      const id = runs.length;
      runs.push({ id, dir: 'd', sum: down, cells, clue: c });
      for (const q of cells) runOf[q][1] = id;
    }
  }
  const peers = Array.from({ length: N }, (_, c) => {
    if (!white[c]) return [];
    const s = new Set<number>();
    for (const id of runOf[c]) if (id >= 0) for (const q of runs[id].cells) if (q !== c) s.add(q);
    return [...s];
  });
  const ctx: Ctx = { p, w, h, N, white, whites, runs, runOf, peers };
  CTX_CACHE.set(p, ctx);
  return ctx;
}

export const cellName = (ctx: Ctx, c: number) => `${Math.floor(c / ctx.w) + 1}행 ${(c % ctx.w) + 1}열`;
export const cellList = (ctx: Ctx, cells: number[]) => cells.map((c) => cellName(ctx, c)).join(', ');
export function runName(ctx: Ctx, run: Run): string {
  const a = run.cells[0], b = run.cells[run.cells.length - 1];
  if (run.dir === 'a') return `${Math.floor(a / ctx.w) + 1}행 ${(a % ctx.w) + 1}~${(b % ctx.w) + 1}열 가로줄`;
  return `${(a % ctx.w) + 1}열 ${Math.floor(a / ctx.w) + 1}~${Math.floor(b / ctx.w) + 1}행 세로줄`;
}
export const runLabel = (ctx: Ctx, run: Run) => `${runName(ctx, run)}(${run.cells.length}칸, 합 ${run.sum})`;
export const runUnit = (run: Run) => `run${run.id}`;

// ── 풀이 상태 ─────────────────────────────────────
export interface SState {
  values: number[];
  cand: number[];
}

export function place(ctx: Ctx, st: SState, cell: number, d: number): SState {
  const values = st.values.slice(), cand = st.cand.slice();
  values[cell] = d;
  cand[cell] = bit(d);
  for (const q of ctx.peers[cell]) if (!values[q]) cand[q] &= ~bit(d);
  return { values, cand };
}

export function eliminate(st: SState, items: { cell: number; digit: number }[]): SState {
  const cand = st.cand.slice();
  for (const { cell, digit } of items) if (!st.values[cell]) cand[cell] &= ~bit(digit);
  return { values: st.values, cand };
}

export const initialState = (ctx: Ctx): SState => ({
  values: new Array(ctx.N).fill(0),
  cand: ctx.white.map((x) => (x ? FULL : 0)),
});

export function basicCandidates(ctx: Ctx, values: number[]): number[] {
  return values.map((v, c) => {
    if (!ctx.white[c]) return 0;
    if (v) return bit(v);
    let m = FULL;
    for (const q of ctx.peers[c]) if (values[q]) m &= ~bit(values[q]);
    return m;
  });
}

export const isSolved = (ctx: Ctx, st: SState) => ctx.whites.every((c) => st.values[c] > 0);

export function placedMask(st: SState, run: Run): number {
  let m = 0;
  for (const c of run.cells) if (st.values[c]) m |= bit(st.values[c]);
  return m;
}

/** 이미 들어간 숫자만 고려한 조합 (한 줄만 보고 아는 것) */
export function staticCombos(st: SState, run: Run): number[] {
  const P = placedMask(st, run);
  return combosFor(run.cells.length, run.sum).filter((C) => (C & P) === P);
}

/** 빈칸들에 숫자 묶음 R을 하나씩 나눠 놓을 수 있는가 (이분 매칭) */
function canAssign(cands: number[], R: number): boolean {
  const ds = digitsOf(R);
  if (ds.length !== cands.length) return false;
  const owner = new Array(10).fill(-1);
  const tryCell = (i: number, seen: boolean[]): boolean => {
    for (const d of ds) {
      if (!(cands[i] & bit(d)) || seen[d]) continue;
      seen[d] = true;
      if (owner[d] < 0 || tryCell(owner[d], seen)) { owner[d] = i; return true; }
    }
    return false;
  };
  for (let i = 0; i < cands.length; i++) if (!tryCell(i, new Array(10).fill(false))) return false;
  return true;
}

/** 칸 후보와도 맞는 조합 (남은 숫자를 빈칸에 실제로 나눠 놓을 수 있는 것) */
export function viableCombos(st: SState, run: Run): number[] {
  const P = placedMask(st, run);
  const cands = run.cells.filter((c) => !st.values[c]).map((c) => st.cand[c]);
  return combosFor(run.cells.length, run.sum).filter((C) => (C & P) === P && canAssign(cands, C & ~P));
}

export function broken(ctx: Ctx, st: SState): string | null {
  for (const c of ctx.whites) if (!st.values[c] && !st.cand[c]) return `${cellName(ctx, c)}에 들어갈 숫자가 없어져요`;
  for (const run of ctx.runs) {
    let seen = 0;
    for (const c of run.cells) {
      const v = st.values[c];
      if (!v) continue;
      if (seen & bit(v)) return `${runName(ctx, run)}에 ${josaD(v, '이', '가')} 두 번 들어가요`;
      seen |= bit(v);
    }
    if (!viableCombos(st, run).length) return `${runLabel(ctx, run)}의 합을 맞출 수 없어요`;
  }
  return null;
}

// ── 사람 기법 ─────────────────────────────────────
export type KakuroTech =
  | 'kakuro-last-cell' | 'kakuro-naked-single' | 'kakuro-combo'
  | 'kakuro-hidden-single' | 'kakuro-combo-cross'
  | 'kakuro-naked-pair' | 'kakuro-naked-triple' | 'kakuro-region-sum' | 'kakuro-run-fit'
  | 'kakuro-assume';

export interface RegionInfo {
  /** 영역 칸 */
  area: number[];
  band: string;
  mode: 'innie' | 'outie';
  /** 영역을 덮는 방향(가로 또는 세로)의 줄 합 */
  mainDir: 'a' | 'd';
  mainSum: number;
  mainRuns: number[];
  /** 영역 안에 완전히 들어 있는 반대 방향 줄 */
  insideRuns: number[];
  insideSum: number;
  /** 영역 밖으로 이어지는 반대 방향 줄 (outie) */
  partialRuns: number[];
  partialSum: number;
  placedSum: number;
  targets: number[];
  value: number;
}

export interface Step {
  tech: KakuroTech;
  place?: { cell: number; digit: number };
  elim?: { cell: number; digit: number }[];
  pattern: number[];
  /** 'run<id>' 또는 'area:<칸,…>' */
  units: string[];
  run?: number;
  digits?: number[];
  /** 조합 설명: 원래 조합 / 남은 조합 */
  combos?: number[];
  kept?: number[];
  region?: RegionInfo;
  assume?: { cell: number; digit: number; reason: string; steps: number };
  /** 교차한 다른 줄 (후보 하나) */
  cross?: number[];
  /** 조합 교차에서 남은 두 칸의 짝을 맞춘 경우 */
  pair?: boolean;
}

type TechFn = (ctx: Ctx, st: SState) => Step | null;

const lastCell: TechFn = (ctx, st) => {
  for (const run of ctx.runs) {
    const empty = run.cells.filter((c) => !st.values[c]);
    if (empty.length !== 1) continue;
    const P = placedMask(st, run);
    const d = run.sum - maskSum(P);
    const c = empty[0];
    if (d < 1 || d > 9 || P & bit(d) || !(st.cand[c] & bit(d))) continue;
    return { tech: 'kakuro-last-cell', place: { cell: c, digit: d }, pattern: run.cells.slice(), units: [runUnit(run)], run: run.id, digits: [d] };
  }
  return null;
};

const nakedSingle: TechFn = (ctx, st) => {
  for (const c of ctx.whites) {
    if (st.values[c] || popcount(st.cand[c]) !== 1) continue;
    const d = lowest(st.cand[c]);
    return {
      tech: 'kakuro-naked-single', place: { cell: c, digit: d }, pattern: [c],
      units: ctx.runOf[c].filter((id) => id >= 0).map((id) => runUnit(ctx.runs[id])), digits: [d], cross: ctx.runOf[c],
    };
  }
  return null;
};

function runElims(st: SState, run: Run, combos: number[]) {
  const P = placedMask(st, run);
  let U = 0;
  for (const C of combos) U |= C & ~P;
  const elim: { cell: number; digit: number }[] = [];
  for (const c of run.cells) {
    if (st.values[c]) continue;
    for (const d of digitsOf(st.cand[c] & ~U)) elim.push({ cell: c, digit: d });
  }
  return elim;
}

const combo: TechFn = (ctx, st) => {
  let best: Step | null = null, bestN = 99;
  for (const run of ctx.runs) {
    if (run.cells.every((c) => st.values[c])) continue;
    const cs = staticCombos(st, run);
    if (!cs.length || cs.length >= bestN) continue;
    const elim = runElims(st, run, cs);
    if (!elim.length) continue;
    best = { tech: 'kakuro-combo', elim, pattern: run.cells.slice(), units: [runUnit(run)], run: run.id, combos: cs };
    bestN = cs.length;
  }
  return best;
};

const hiddenSingle: TechFn = (ctx, st) => {
  for (const run of ctx.runs) {
    const empties = run.cells.filter((c) => !st.values[c]);
    if (empties.length < 2) continue;
    const V = viableCombos(st, run);
    if (!V.length) continue;
    const P = placedMask(st, run);
    let req = FULL;
    for (const C of V) req &= C & ~P;
    for (const d of digitsOf(req)) {
      const where = empties.filter((c) => st.cand[c] & bit(d));
      if (where.length !== 1 || popcount(st.cand[where[0]]) === 1) continue;
      return {
        tech: 'kakuro-hidden-single', place: { cell: where[0], digit: d }, pattern: run.cells.slice(),
        units: [runUnit(run)], run: run.id, digits: [d], kept: V,
      };
    }
  }
  return null;
};

/** 조합마다 남은 숫자를 빈칸에 실제로 배치해 보고, 어떤 배치에도 쓰이지 않는 후보를 지운다 */
function exactElims(st: SState, run: Run, V: number[]) {
  const empties = run.cells.filter((c) => !st.values[c]);
  const cands = empties.map((c) => st.cand[c]);
  const P = placedMask(st, run);
  const allowed = new Array(empties.length).fill(0);
  for (const C of V) {
    const R = C & ~P;
    empties.forEach((_, i) => {
      for (const d of digitsOf(cands[i] & R & ~allowed[i])) {
        const rest = cands.filter((_, j) => j !== i);
        if (canAssign(rest, R & ~bit(d))) allowed[i] |= bit(d);
      }
    });
  }
  const elim: { cell: number; digit: number }[] = [];
  empties.forEach((c, i) => { for (const d of digitsOf(cands[i] & ~allowed[i])) elim.push({ cell: c, digit: d }); });
  return elim;
}

/** 빈칸이 셋 이하인 줄은 배치까지 맞춰 보고(P2), 더 긴 줄은 조합 합집합만 쓴다 */
function crossElims(st: SState, run: Run, V: number[]) {
  const empties = run.cells.filter((c) => !st.values[c]).length;
  return empties <= 3 ? exactElims(st, run, V) : runElims(st, run, V);
}

const comboCross: TechFn = (ctx, st) => {
  let best: Step | null = null, bestN = 99;
  for (const run of ctx.runs) {
    if (run.cells.every((c) => st.values[c])) continue;
    const V = viableCombos(st, run);
    if (!V.length || V.length >= bestN) continue;
    const elim = crossElims(st, run, V);
    if (!elim.length) continue;
    best = {
      tech: 'kakuro-combo-cross', elim, pattern: run.cells.slice(), units: [runUnit(run)], run: run.id,
      combos: staticCombos(st, run), kept: V, pair: run.cells.filter((c) => !st.values[c]).length === 2,
    };
    bestN = V.length;
  }
  return best;
};

/** 긴 줄(빈칸 4칸 이상)에서 조합별 배치를 끝까지 맞춰 보기 */
const runFit: TechFn = (ctx, st) => {
  for (const run of ctx.runs) {
    if (run.cells.filter((c) => !st.values[c]).length < 4) continue;
    const V = viableCombos(st, run);
    if (!V.length) continue;
    const elim = exactElims(st, run, V);
    if (!elim.length) continue;
    return { tech: 'kakuro-run-fit', elim, pattern: run.cells.slice(), units: [runUnit(run)], run: run.id, kept: V };
  }
  return null;
};

function nakedSubset(size: 2 | 3): TechFn {
  return (ctx, st) => {
    for (const run of ctx.runs) {
      const open = run.cells.filter((c) => !st.values[c] && popcount(st.cand[c]) <= size);
      if (open.length < size) continue;
      const pick = (from: number, chosen: number[], mask: number): Step | null => {
        if (chosen.length === size) {
          if (popcount(mask) !== size) return null;
          const elim: { cell: number; digit: number }[] = [];
          for (const c of run.cells) {
            if (st.values[c] || chosen.includes(c)) continue;
            for (const d of digitsOf(st.cand[c] & mask)) elim.push({ cell: c, digit: d });
          }
          if (!elim.length) return null;
          return {
            tech: size === 2 ? 'kakuro-naked-pair' : 'kakuro-naked-triple', elim, pattern: chosen.slice(),
            units: [runUnit(run)], run: run.id, digits: digitsOf(mask),
          };
        }
        for (let i = from; i < open.length; i++) {
          const m = mask | st.cand[open[i]];
          if (popcount(m) > size) continue;
          const r = pick(i + 1, [...chosen, open[i]], m);
          if (r) return r;
        }
        return null;
      };
      const r = pick(0, [], 0);
      if (r) return r;
    }
    return null;
  };
}

function pairSumElims(ctx: Ctx, st: SState, a: number, b: number, S: number) {
  const peer = ctx.peers[a].includes(b);
  const elim: { cell: number; digit: number }[] = [];
  for (const [x, y] of [[a, b], [b, a]]) {
    for (const d of digitsOf(st.cand[x])) {
      const e = S - d;
      if (!(e >= 1 && e <= 9 && st.cand[y] & bit(e) && !(peer && e === d))) elim.push({ cell: x, digit: d });
    }
  }
  return elim;
}

const regionSum: TechFn = (ctx, st) => {
  const { w } = ctx;
  for (const orient of ['row', 'col'] as const) {
    const span = orient === 'row' ? ctx.h : ctx.w;
    const pi = orient === 'row' ? 0 : 1, si = 1 - pi;
    const pos = (c: number) => (orient === 'row' ? Math.floor(c / w) : c % w);
    for (let len = 1; len < span; len++) {
      for (let start = 1; start + len <= span; start++) {
        const inBand = (c: number) => pos(c) >= start && pos(c) < start + len;
        const band = orient === 'row'
          ? (len === 1 ? `${start + 1}행` : `${start + 1}~${start + len}행`)
          : (len === 1 ? `${start + 1}열` : `${start + 1}~${start + len}열`);
        const seen = new Set<number>();
        for (const c0 of ctx.whites) {
          if (!inBand(c0) || seen.has(c0)) continue;
          const comp: number[] = [];
          const stack = [c0];
          seen.add(c0);
          while (stack.length) {
            const c = stack.pop()!;
            comp.push(c);
            const r = Math.floor(c / w), k = c % w;
            for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const rr = r + dr, kk = k + dc;
              if (rr < 0 || kk < 0 || rr >= ctx.h || kk >= w) continue;
              const x = rr * w + kk;
              if (ctx.white[x] && inBand(x) && !seen.has(x)) { seen.add(x); stack.push(x); }
            }
          }
          comp.sort((a, b) => a - b);
          const mainRuns = [...new Set(comp.map((c) => ctx.runOf[c][pi]))];
          const secRuns = [...new Set(comp.map((c) => ctx.runOf[c][si]))];
          const inside = secRuns.filter((id) => ctx.runs[id].cells.every(inBand));
          const partial = secRuns.filter((id) => !inside.includes(id));
          if (!inside.length && !partial.length) continue;
          const mainSum = mainRuns.reduce((a, id) => a + ctx.runs[id].sum, 0);
          const insideSum = inside.reduce((a, id) => a + ctx.runs[id].sum, 0);
          const covered = new Set(inside.flatMap((id) => ctx.runs[id].cells));
          const rest = comp.filter((c) => !covered.has(c));
          const restPlaced = rest.filter((c) => st.values[c]).reduce((a, c) => a + st.values[c], 0);
          const unknown = rest.filter((c) => !st.values[c]);
          const base = { area: comp, band, mainDir: (pi === 0 ? 'a' : 'd') as 'a' | 'd', mainSum, mainRuns, insideRuns: inside, insideSum };
          const tryTargets = (targets: number[], S: number, info: RegionInfo): Step | null => {
            if (targets.length === 1) {
              const c = targets[0];
              if (S >= 1 && S <= 9 && st.cand[c] & bit(S)) {
                return { tech: 'kakuro-region-sum', place: { cell: c, digit: S }, pattern: targets, units: [`area:${comp.join(',')}`], region: info };
              }
            } else if (targets.length === 2) {
              const elim = pairSumElims(ctx, st, targets[0], targets[1], S);
              if (elim.length) return { tech: 'kakuro-region-sum', elim, pattern: targets, units: [`area:${comp.join(',')}`], region: info };
            }
            return null;
          };
          if (inside.length && (unknown.length === 1 || unknown.length === 2)) {
            const S = mainSum - insideSum - restPlaced;
            const r = tryTargets(unknown, S, { ...base, mode: 'innie', partialRuns: [], partialSum: 0, placedSum: restPlaced, targets: unknown, value: S });
            if (r) return r;
          }
          if (!partial.length) continue;
          const partialSum = partial.reduce((a, id) => a + ctx.runs[id].sum, 0);
          const outside = partial.flatMap((id) => ctx.runs[id].cells.filter((c) => !inBand(c)));
          const outPlaced = outside.filter((c) => st.values[c]).reduce((a, c) => a + st.values[c], 0);
          const outUnknown = outside.filter((c) => !st.values[c]);
          if (outUnknown.length !== 1 && outUnknown.length !== 2) continue;
          const S = partialSum - (mainSum - insideSum) - outPlaced;
          const r = tryTargets(outUnknown, S, { ...base, mode: 'outie', partialRuns: partial, partialSum, placedSum: outPlaced, targets: outUnknown, value: S });
          if (r) return r;
        }
      }
    }
  }
  return null;
};

export function applyStep(ctx: Ctx, st: SState, s: Step): SState {
  if (s.place) return place(ctx, st, s.place.cell, s.place.digit);
  return eliminate(st, s.elim ?? []);
}

function propagate(ctx: Ctx, st: SState, maxSteps = 600): { contradiction: string | null; steps: number } {
  let s = st;
  for (let i = 0; i < maxSteps; i++) {
    const why = broken(ctx, s);
    if (why) return { contradiction: why, steps: i };
    if (isSolved(ctx, s)) return { contradiction: null, steps: i };
    const step = nextStep(ctx, s, 3);
    if (!step) return { contradiction: null, steps: i };
    s = applyStep(ctx, s, step);
  }
  return { contradiction: null, steps: maxSteps };
}

const assume: TechFn = (ctx, st) => {
  for (const width of [2, 3]) {
    for (const c of ctx.whites) {
      if (st.values[c] || popcount(st.cand[c]) !== width) continue;
      for (const d of digitsOf(st.cand[c])) {
        const r = propagate(ctx, place(ctx, st, c, d));
        if (!r.contradiction) continue;
        return {
          tech: 'kakuro-assume', elim: [{ cell: c, digit: d }], pattern: [c], units: [], digits: digitsOf(st.cand[c]),
          assume: { cell: c, digit: d, reason: r.contradiction, steps: r.steps },
        };
      }
    }
  }
  return null;
};

export interface TechDef { id: KakuroTech; level: 1 | 2 | 3 | 4; name: string; fn: TechFn }

export const TECHS: TechDef[] = [
  { id: 'kakuro-last-cell', level: 1, name: '줄의 마지막 칸', fn: lastCell },
  { id: 'kakuro-naked-single', level: 1, name: '칸 교차(후보 하나)', fn: nakedSingle },
  { id: 'kakuro-combo', level: 1, name: '조합 후보', fn: combo },
  { id: 'kakuro-hidden-single', level: 2, name: '줄 안 숨은 싱글', fn: hiddenSingle },
  { id: 'kakuro-combo-cross', level: 2, name: '조합 교차 소거', fn: comboCross },
  { id: 'kakuro-naked-pair', level: 3, name: '네이키드 페어', fn: nakedSubset(2) },
  { id: 'kakuro-naked-triple', level: 3, name: '네이키드 트리플', fn: nakedSubset(3) },
  { id: 'kakuro-region-sum', level: 3, name: '영역 합 빼기', fn: regionSum },
  { id: 'kakuro-run-fit', level: 3, name: '긴 줄 배치 맞추기', fn: runFit },
  { id: 'kakuro-assume', level: 4, name: '가정·모순', fn: assume },
];
export const TECH_BY_ID = Object.fromEntries(TECHS.map((t) => [t.id, t])) as Record<KakuroTech, TechDef>;

export function nextStep(ctx: Ctx, st: SState, maxLevel = 4): Step | null {
  for (const t of TECHS) {
    if (t.level > maxLevel) break;
    const s = t.fn(ctx, st);
    if (s) return s;
  }
  return null;
}

export interface HumanResult {
  solved: boolean;
  counts: Record<string, number>;
  level: number;
  hardest: KakuroTech | null;
  steps: number;
}

export function solveHuman(ctx: Ctx, maxSteps = 2000): HumanResult {
  let st = initialState(ctx);
  const counts: Record<string, number> = {};
  let steps = 0, solved = false;
  while (steps < maxSteps) {
    if (broken(ctx, st)) break;
    if (isSolved(ctx, st)) { solved = true; break; }
    const s = nextStep(ctx, st);
    if (!s) break;
    counts[s.tech] = (counts[s.tech] ?? 0) + 1;
    st = applyStep(ctx, st, s);
    steps++;
  }
  const used = TECHS.filter((t) => counts[t.id]);
  const level = used.reduce((a, t) => Math.max(a, t.level), 0);
  const hardest = used.filter((t) => t.level === level).pop()?.id ?? null;
  return { solved, counts, level, hardest, steps };
}

// ── 전수 탐색 (해 개수) ───────────────────────────
export function searchSolutions(ctx: Ctx, limit: number, nodeLimit = 300000): { sols: string[]; aborted: boolean } {
  const sols: string[] = [];
  const values = new Array(ctx.N).fill(0);
  const runP = new Array(ctx.runs.length).fill(0);
  const runEmpty = ctx.runs.map((r) => r.cells.length);
  let nodes = 0, aborted = false;
  const allowed = (id: number) => {
    const run = ctx.runs[id], P = runP[id];
    let U = 0;
    for (const C of combosFor(run.cells.length, run.sum)) if ((C & P) === P) U |= C;
    return U & ~P;
  };
  const dfs = () => {
    if (sols.length >= limit || aborted) return;
    if (++nodes > nodeLimit) { aborted = true; return; }
    const runAllowed = ctx.runs.map((_, id) => allowed(id));
    for (let id = 0; id < ctx.runs.length; id++) if (runEmpty[id] && !runAllowed[id]) return;
    let best = -1, bestMask = 0, bestCnt = 99;
    for (const c of ctx.whites) {
      if (values[c]) continue;
      const [a, d] = ctx.runOf[c];
      const m = runAllowed[a] & runAllowed[d];
      const k = popcount(m);
      if (k < bestCnt) { bestCnt = k; best = c; bestMask = m; if (!k) return; }
    }
    if (best < 0) {
      // 모든 줄이 합까지 맞는지 (조합표 덕분에 이미 보장되지만 한 번 더)
      for (let id = 0; id < ctx.runs.length; id++) if (maskSum(runP[id]) !== ctx.runs[id].sum) return;
      sols.push(values.map((v) => String(v)).join(''));
      return;
    }
    const [a, d] = ctx.runOf[best];
    for (const x of digitsOf(bestMask)) {
      values[best] = x;
      runP[a] |= bit(x); runP[d] |= bit(x);
      runEmpty[a]--; runEmpty[d]--;
      dfs();
      runP[a] &= ~bit(x); runP[d] &= ~bit(x);
      runEmpty[a]++; runEmpty[d]++;
      values[best] = 0;
      if (sols.length >= limit || aborted) return;
    }
  };
  dfs();
  return { sols, aborted };
}
