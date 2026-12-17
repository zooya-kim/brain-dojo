/**
 * 켄켄 생성: 무작위 라틴 방진 → 무작위 케이지 분할(1~4칸) → 연산 고르기 → 해 유일성 확인 → 사람 기법 등급이 라운드와 맞으면 채택.
 */
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { def, SIZE } from './kind';
import { cageLabel, makeCtx, searchSolutions, TECH_BY_ID } from './logic';
import type { KenkenCage, KenkenOp, KenkenPuzzle } from './types';

function latin(n: number, rng: Rng): number[] | null {
  const v = new Array(n * n).fill(0);
  let nodes = 0;
  const rec = (i: number): boolean => {
    if (i === n * n) return true;
    if (++nodes > 20000) return false;
    const r = Math.floor(i / n), c = i % n;
    const ds = rng.shuffle(Array.from({ length: n }, (_, k) => k + 1));
    for (const d of ds) {
      let ok = true;
      for (let k = 0; k < c && ok; k++) if (v[r * n + k] === d) ok = false;
      for (let k = 0; k < r && ok; k++) if (v[k * n + c] === d) ok = false;
      if (!ok) continue;
      v[i] = d;
      if (rec(i + 1)) return true;
    }
    v[i] = 0;
    return false;
  };
  return rec(0) ? v : null;
}

/** 라운드별 케이지 크기 분포 [1칸, 2칸, 3칸, 4칸] */
const SIZE_W: Record<Round, number[]> = {
  1: [0.14, 0.56, 0.3, 0],
  2: [0.08, 0.5, 0.36, 0.06],
  3: [0.05, 0.46, 0.38, 0.11],
  4: [0.03, 0.42, 0.4, 0.15],
};

function pickWeighted(rng: Rng, w: number[]): number {
  let x = rng.next() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    x -= w[i];
    if (x < 0) return i;
  }
  return w.length - 1;
}

function partition(n: number, rng: Rng, round: Round): number[][] {
  const N = n * n;
  const owner = new Array(N).fill(-1);
  const cages: number[][] = [];
  for (const start of rng.shuffle(Array.from({ length: N }, (_, i) => i))) {
    if (owner[start] >= 0) continue;
    const want = pickWeighted(rng, SIZE_W[round]) + 1;
    const cage = [start];
    owner[start] = cages.length;
    while (cage.length < want) {
      const nb: number[] = [];
      for (const c of cage) {
        const r = Math.floor(c / n), k = c % n;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const rr = r + dr, cc = k + dc;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const x = rr * n + cc;
          if (owner[x] < 0 && !nb.includes(x)) nb.push(x);
        }
      }
      if (!nb.length) break;
      const x = rng.pick(nb);
      owner[x] = cages.length;
      cage.push(x);
    }
    cages.push(cage.sort((a, b) => a - b));
  }
  return cages;
}

function chooseOp(vals: number[], rng: Rng): { op: KenkenOp; target: number } {
  if (vals.length === 1) return { op: '=', target: vals[0] };
  const sum = vals.reduce((a, b) => a + b, 0);
  const prod = vals.reduce((a, b) => a * b, 1);
  if (vals.length === 2) {
    const hi = Math.max(...vals), lo = Math.min(...vals);
    const opts: [KenkenOp, number, number][] = [['-', hi - lo, 0.3], ['+', sum, 0.2], ['*', prod, 0.17]];
    if (hi % lo === 0) opts.push(['/', hi / lo, 0.45]);
    const i = pickWeighted(rng, opts.map((o) => o[2]));
    return { op: opts[i][0], target: opts[i][1] };
  }
  return rng.next() < 0.55 || prod > 400 ? { op: '+', target: sum } : { op: '*', target: prod };
}

/** 유일해인 후보 문제 하나 (등급 확인 전) */
export function build(round: Round, rng: Rng): { puzzle: KenkenPuzzle; sol: number[] } | null {
  const n = SIZE[round];
  const sol = latin(n, rng);
  if (!sol) return null;
  const cages: KenkenCage[] = partition(n, rng, round).map((cells) => ({ cells, ...chooseOp(cells.map((c) => sol[c]), rng) }));
  // 주어진 칸(1칸 케이지)이 너무 많으면 버린다
  const singles = cages.filter((c) => c.op === '=').length;
  if (singles > Math.ceil(n * (round === 1 ? 0.75 : 0.5))) return null;
  const puzzle: KenkenPuzzle = { n, cages };
  const found = searchSolutions(makeCtx(puzzle), 2, 50000);
  if (found.aborted || found.sols.length !== 1) return null;
  return { puzzle, sol };
}

export const make: Maker = (round, rng) => {
  const b = build(round, rng);
  if (!b) return null;
  const { puzzle, sol } = b;
  const { n, cages } = puzzle;
  const grade = def.grader.grade(puzzle);
  if (!grade || grade.tier !== round) return null;
  // 라운드 안에서도 너무 싱거운 판은 버린다
  const tc = grade.techniqueCounts;
  if (round === 1 && cages.filter((c) => c.op === '=').length > 2) return null;
  if (round === 2 && (tc['kenken-cage-cross'] ?? 0) + (tc['kenken-cage-line'] ?? 0) < 2) return null;
  const solution = sol.join('');
  const used = Object.entries(grade.techniqueCounts)
    .sort((a, b) => TECH_BY_ID[b[0] as keyof typeof TECH_BY_ID].level - TECH_BY_ID[a[0] as keyof typeof TECH_BY_ID].level)
    .map(([id, c]) => `${TECH_BY_ID[id as keyof typeof TECH_BY_ID].name} ${c}회`);
  const hardest = TECH_BY_ID[grade.hardest as keyof typeof TECH_BY_ID];
  const big = cages.filter((c) => c.cells.length >= 3).map(cageLabel);
  const explanation =
    `가장 어려운 단계는 ‘${hardest.name}’(P${hardest.level})예요. 사용한 기법: ${used.join(', ')}.` +
    (big.length ? ` 세 칸 이상 케이지(${big.slice(0, 4).join(', ')}${big.length > 4 ? ' 등' : ''})는 조합을 먼저 적어 두면 편해요.` : '');
  return { puzzle, solution, grade, explanation, meta: { source: 'generated', note: `${n}x${n} cages=${cages.length}` } };
};
