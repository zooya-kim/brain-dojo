/** Node 전용: 스도쿠 생성기. 완성판 → 대칭으로 단서 제거(유일해 유지) → 논리 솔버 등급 */
import type { Rng } from '../../core/rng';
import type { Round } from '../../core/types';
import { ALL, bit, boxOf, type Cage, colOf, digitsOf, type Geo, geometryOf, gridToString, popcount, rowOf } from './grid';
import { gradeFromTrace, killerGrade, logicSolve } from './logic/solver';
import { countGrid, countVariant, type SudokuPuzzle } from './validator';

export function fillGrid(rng: Rng): number[] {
  const v = new Array(81).fill(0);
  const rm = new Array(9).fill(0), cm = new Array(9).fill(0), bm = new Array(9).fill(0);
  const rec = (c: number): boolean => {
    if (c === 81) return true;
    const r = rowOf(c), cc = colOf(c), b = boxOf(c);
    const opts = rng.shuffle(digitsOf(ALL & ~(rm[r] | cm[cc] | bm[b])));
    for (const d of opts) {
      const bb = bit(d);
      v[c] = d; rm[r] |= bb; cm[cc] |= bb; bm[b] |= bb;
      if (rec(c + 1)) return true;
      rm[r] &= ~bb; cm[cc] &= ~bb; bm[b] &= ~bb; v[c] = 0;
    }
    return false;
  };
  rec(0);
  return v;
}

/** 라운드 1은 단서를 넉넉히 남겨 몸풀기 느낌을 살린다 */
const MIN_CLUES: Record<Round, number> = { 1: 32, 2: 24, 3: 17, 4: 17 };

/** 등급과 무관하게 유일해 문제 하나 (등급 판정은 gen 스크립트에서) */
export function makeSudoku(round: Round, rng: Rng): { grid: string; solution: string } {
  const sol = fillGrid(rng);
  const g = sol.slice();
  const order = rng.shuffle(Array.from({ length: 41 }, (_, i) => i));
  let clues = 81;
  for (const i of order) {
    const pair = i === 40 ? [40] : [i, 80 - i];
    if (clues - pair.length < MIN_CLUES[round]) continue;
    const saved = pair.map((c) => g[c]);
    for (const c of pair) g[c] = 0;
    if (countGrid(g, 2) !== 1) pair.forEach((c, k) => (g[c] = saved[k]));
    else clues -= pair.length;
  }
  return { grid: gridToString(g), solution: gridToString(sol) };
}

// ── 변형 스도쿠 (대각선·짝홀·킬러) ─────────────────

/** 구조(geo)를 지키는 무작위 완성판 (MRV + 무작위 숫자 순서) */
export function fillGeo(rng: Rng, geo: Geo): number[] {
  const v = new Array(81).fill(0);
  const um = new Array(geo.units.length).fill(0);
  const rec = (): boolean => {
    let best = -1, bestMask = 0, bestN = 10;
    for (let c = 0; c < 81; c++) {
      if (v[c]) continue;
      let used = 0;
      for (const u of geo.cellUnits[c]) used |= um[u];
      const m = ALL & ~used & geo.allowed[c];
      const n = popcount(m);
      if (n < bestN) { best = c; bestMask = m; bestN = n; if (n <= 1) break; }
    }
    if (best < 0) return true;
    for (const d of rng.shuffle(digitsOf(bestMask))) {
      const bb = bit(d);
      v[best] = d;
      for (const u of geo.cellUnits[best]) um[u] |= bb;
      if (rec()) return true;
      for (const u of geo.cellUnits[best]) um[u] &= ~bb;
      v[best] = 0;
    }
    return false;
  };
  rec();
  return v;
}

const V_MIN_CLUES: Record<'diagonal' | 'evenodd', Record<Round, number>> = {
  diagonal: { 1: 32, 2: 24, 3: 17, 4: 17 },
  evenodd: { 1: 30, 2: 22, 3: 14, 4: 14 },
};

/**
 * 대칭으로 단서를 지우며 유일해 유지. 지운 뒤 논리 솔버 단계가 목표 라운드를 넘거나
 * 기법 범위를 벗어나면 그 쌍은 되돌린다 → 목표 단계 안에서 가능한 한 어려운 문제.
 */
function reduceClues(sol: number[], geo: Geo, min: number, round: Round, rng: Rng): number[] {
  const g = sol.slice();
  const order = rng.shuffle(Array.from({ length: 41 }, (_, i) => i));
  let clues = 81;
  for (const i of order) {
    const pair = i === 40 ? [40] : [i, 80 - i];
    if (clues - pair.length < min) continue;
    const saved = pair.map((c) => g[c]);
    for (const c of pair) g[c] = 0;
    let ok = countVariant(g, geo, 2) === 1;
    if (ok) {
      const grade = gradeFromTrace(logicSolve(g, { geo }));
      ok = !!grade && grade.tier <= round;
    }
    if (!ok) pair.forEach((c, k) => (g[c] = saved[k]));
    else clues -= pair.length;
  }
  return g;
}

export function makeDiagonal(round: Round, rng: Rng): { puzzle: SudokuPuzzle; solution: string } {
  const spec: SudokuPuzzle = { grid: '', variant: 'diagonal' };
  const geo = geometryOf(spec);
  const sol = fillGeo(rng, geo);
  const g = reduceClues(sol, geo, V_MIN_CLUES.diagonal[round], round, rng);
  return { puzzle: { variant: 'diagonal', grid: gridToString(g) }, solution: gridToString(sol) };
}

export function makeEvenOdd(round: Round, rng: Rng): { puzzle: SudokuPuzzle; solution: string } {
  const sol = fillGrid(rng);
  const evens = rng.shuffle(Array.from({ length: 81 }, (_, c) => c).filter((c) => sol[c] % 2 === 0));
  const even = evens.slice(0, 14 + rng.int(7)).sort((a, b) => a - b);
  const spec: SudokuPuzzle = { grid: '', variant: 'evenodd', even };
  const geo = geometryOf(spec);
  const g = reduceClues(sol, geo, V_MIN_CLUES.evenodd[round], round, rng);
  return { puzzle: { variant: 'evenodd', grid: gridToString(g), even }, solution: gridToString(sol) };
}

const NB = (c: number) => {
  const r = rowOf(c), k = colOf(c), out: number[] = [];
  if (r > 0) out.push(c - 9);
  if (r < 8) out.push(c + 9);
  if (k > 0) out.push(c - 1);
  if (k < 8) out.push(c + 1);
  return out;
};

/** 완성판을 케이지로 나눈다 (케이지 안 숫자 중복 없음, 1칸 케이지 없음). 실패하면 null */
export const CAGE_SIZES = { small: [2, 2, 2, 3, 3, 3, 3, 4, 4, 5], large: [2, 3, 3, 4, 4, 4, 5, 5, 6] };

export function partitionCages(sol: number[], rng: Rng, sizes: number[] = CAGE_SIZES.small): Cage[] | null {
  const owner = new Array(81).fill(-1);
  const cages: number[][] = [];
  for (const start of rng.shuffle(Array.from({ length: 81 }, (_, c) => c))) {
    if (owner[start] >= 0) continue;
    const want = rng.pick(sizes);
    const cells = [start];
    let used = bit(sol[start]);
    owner[start] = cages.length;
    while (cells.length < want) {
      const front = cells.flatMap(NB).filter((c) => owner[c] < 0 && !(used & bit(sol[c])));
      if (!front.length) break;
      const c = rng.pick(front);
      cells.push(c);
      owner[c] = cages.length;
      used |= bit(sol[c]);
    }
    cages.push(cells);
  }
  // 1칸 케이지는 이웃 케이지에 붙인다
  for (let i = 0; i < cages.length; i++) {
    if (cages[i].length !== 1) continue;
    const c = cages[i][0];
    const opts = NB(c).map((n) => owner[n]).filter((j) => j !== i && cages[j].length >= 1 && cages[j].length < 6
      && !cages[j].some((x) => sol[x] === sol[c]));
    if (!opts.length) return null;
    const j = rng.pick(opts);
    cages[j].push(c);
    owner[c] = j;
    cages[i] = [];
  }
  return cages.filter((cs) => cs.length).map((cs) => {
    const cells = cs.sort((a, b) => a - b);
    return { cells, sum: cells.reduce((t, c) => t + sol[c], 0) };
  });
}

/** 유일해 탐색 노드 한도 (넘기면 그 후보는 버린다) */
const KILLER_BUDGET = 60000;

/**
 * 킬러: 완성판 → 작은 케이지로 나눔 → 논리 솔버로 풀리면 유일해(모든 기법은 건전한 추론).
 * 풀리지 않으면 다른 해와 갈리는 칸에 단서를 몇 개 더한다(최대 maxGivens).
 * 그다음 이웃 케이지를 무작위로 합쳐 정보를 줄이며 목표 라운드에 맞춘다
 * (R3: 케이지 조합 + 45 규칙이 모두 필요, R4: 거기에 클래식 T3~T4 기법까지 필요해지면 멈춤).
 */
export function makeKiller(
  round: Round, rng: Rng, opts: { sizes?: number[]; maxGivens?: number; merges?: number; maxSize?: number } = {},
): { puzzle: SudokuPuzzle; solution: string } | null {
  const { sizes = CAGE_SIZES.small, maxGivens = 4, merges = 80, maxSize = 6 } = opts;
  const sol = fillGrid(rng);
  const first = partitionCages(sol, rng, sizes);
  if (!first) return null;
  const sortCages = (cs: Cage[]) => cs.sort((a, b) => a.cells[0] - b.cells[0]);
  let cages = sortCages(first);
  const g = new Array(81).fill(0);
  const specOf = (cs: Cage[]): SudokuPuzzle => ({ grid: gridToString(g), variant: 'killer', cages: cs });
  const gradeOf = (cs: Cage[]) => killerGrade(logicSolve(g, { geo: geometryOf(specOf(cs)) }));
  const done = (gr: ReturnType<typeof gradeOf>) => !!gr && gr.tier === round
    && !!gr.techniqueCounts['cage-combo'] && !!gr.techniqueCounts['innie-outie'];
  let grade = gradeOf(cages);
  for (let n = 0; !grade; n++) {
    if (n >= maxGivens) return null;
    const sols: number[][] = [];
    countVariant(g, geometryOf(specOf(cages)), 2, undefined, sols, KILLER_BUDGET);
    let diff = sols.flatMap((s) => s.map((d, c) => (d !== sol[c] ? c : -1)).filter((c) => c >= 0));
    if (!diff.length) diff = g.map((d, c) => (d ? -1 : c)).filter((c) => c >= 0);
    const c = rng.pick(diff);
    g[c] = sol[c];
    grade = gradeOf(cages);
  }
  // 없어도 논리로 풀리는 단서는 지운다
  for (const c of rng.shuffle(g.map((d, i) => (d ? i : -1)).filter((i) => i >= 0))) {
    g[c] = 0;
    const gr = gradeOf(cages);
    if (gr && gr.tier <= round) grade = gr;
    else g[c] = sol[c];
  }
  if (!grade || grade.tier > round) return null;
  for (let tries = 0; tries < merges && !done(grade); tries++) {
    const owner = new Array(81).fill(-1);
    cages.forEach((cg, i) => cg.cells.forEach((c) => (owner[c] = i)));
    const pairs: [number, number][] = [];
    for (let c = 0; c < 81; c++) {
      for (const n of [c + 1, c + 9]) {
        if ((n === c + 1 && colOf(c) === 8) || n > 80) continue;
        const a = owner[c], b = owner[n];
        if (a === b) continue;
        const A = cages[a], B = cages[b];
        if (A.cells.length + B.cells.length > maxSize) continue;
        if (A.cells.some((x) => B.cells.some((y) => sol[x] === sol[y]))) continue;
        pairs.push(a < b ? [a, b] : [b, a]);
      }
    }
    if (!pairs.length) break;
    const [a, b] = rng.pick(pairs);
    const merged: Cage = { cells: [...cages[a].cells, ...cages[b].cells].sort((x, y) => x - y), sum: cages[a].sum + cages[b].sum };
    const next = sortCages([...cages.filter((_, i) => i !== a && i !== b), merged]);
    const gr = gradeOf(next);
    if (gr && gr.tier <= round) {
      cages = next;
      grade = gr;
    }
  }
  if (!done(grade)) return null;
  return { puzzle: specOf(cages), solution: gridToString(sol) };
}