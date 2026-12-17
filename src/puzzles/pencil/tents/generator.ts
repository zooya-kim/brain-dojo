/**
 * 텐트 생성:
 *   1) 서로 닿지 않는 텐트를 무작위로 놓고, 텐트마다 바로 옆 빈칸에 짝 나무를 심는다 → 정답.
 *   2) 행·열 숫자를 센다.
 *   3) 다른 해가 있으면, 그 해에만 있는 텐트 칸 옆 나무를 자기 텐트의 다른 옆칸으로 옮긴다(정답·숫자 그대로). 유일해질 때까지.
 *   4) R1~R3: 목표 단계의 기법만으로 풀리도록 나무를 같은 방식으로 조금씩 옮겨 본다. 사람 기법 솔버로 등급을 확인.
 */
import { josa } from '../../../core/korean';
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { gradeTrace } from './kind';
import { findSolutions, logicSolve, TECH, type TechId, UNK, wellFormed } from './logic';
import type { TnPuzzle } from './types';

export const SPEC: Record<Round, { n: number; trees: number }> = {
  1: { n: 6, trees: 7 },
  2: { n: 8, trees: 12 },
  3: { n: 10, trees: 19 },
  4: { n: 15, trees: 42 },
};
/** R4 에서 허용하는 가정·모순 횟수 상한 */
export const MAX_ASSUME = 8;
/** R2·R3 에서 그 단계 기법이 필요한 최소 횟수 */
export const MIN_HARD = 2;

function orth(n: number, i: number): number[] {
  const r = Math.floor(i / n), c = i % n;
  const out: number[] = [];
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
  }
  return out;
}

interface Layout { n: number; tents: number[]; /** tents[k] 의 짝 나무 */ trees: number[] }

function place(n: number, want: number, rng: Rng): Layout | null {
  const tents: number[] = [];
  const trees: number[] = [];
  const used = new Set<number>();
  const nearTent = (i: number) => tents.some((t) => Math.abs(Math.floor(t / n) - Math.floor(i / n)) <= 1 && Math.abs((t % n) - (i % n)) <= 1);
  for (let tries = 0; tries < want * 60 && tents.length < want; tries++) {
    const c = rng.int(n * n);
    if (used.has(c) || nearTent(c)) continue;
    const spots = orth(n, c).filter((x) => !used.has(x));
    if (!spots.length) continue;
    const t = rng.pick(spots);
    tents.push(c);
    trees.push(t);
    used.add(c);
    used.add(t);
  }
  return tents.length === want ? { n, tents, trees } : null;
}

function toPuzzle(L: Layout): TnPuzzle {
  const { n } = L;
  const rows = new Array(n).fill(0);
  const cols = new Array(n).fill(0);
  for (const t of L.tents) { rows[Math.floor(t / n)]++; cols[t % n]++; }
  return { n, trees: L.trees.slice().sort((a, b) => a - b), rows, cols };
}

/** 나무 k 를 자기 텐트의 다른 옆칸으로 옮길 수 있는 자리 */
function moveSpots(L: Layout, k: number): number[] {
  const occupied = new Set([...L.tents, ...L.trees]);
  return orth(L.n, L.tents[k]).filter((x) => !occupied.has(x));
}

function makeUnique(L: Layout, sol: string, rng: Rng): boolean {
  for (let iter = 0; iter < 60; iter++) {
    const sols = findSolutions(toPuzzle(L), 2);
    if (sols.length === 1) return sols[0] === sol;
    const other = sols.find((s) => s !== sol);
    if (!other) return false;
    // 다른 해에만 있는 텐트 칸 옆의 나무를 옮긴다
    const cand: { k: number; to: number }[] = [];
    for (let i = 0; i < other.length; i++) {
      if (other[i] !== '1' || sol[i] === '1') continue;
      for (const x of orth(L.n, i)) {
        const k = L.trees.indexOf(x);
        if (k < 0) continue;
        for (const to of moveSpots(L, k)) cand.push({ k, to });
      }
    }
    if (!cand.length) return false;
    const mv = rng.pick(cand);
    L.trees[mv.k] = mv.to;
  }
  return false;
}

/**
 * 나무를 자기 텐트 둘레에서 조금씩 옮겨 목표 단계에 맞춘다 (정답·숫자는 그대로).
 * 평가값(작을수록 좋음): 목표 단계까지로 막히면 1000 + 남은 칸, 한 단계 아래로도 풀리면(너무 쉬움) 1, 딱 맞으면 0.
 */
function shape(L: Layout, target: number, rng: Rng, iters: number): boolean {
  const left = (lv: number) => logicSolve(toPuzzle(L), lv).cells.filter((v) => v === UNK).length;
  const score = () => {
    const r = left(target);
    if (r > 0) return 1000 + r;
    return target > 1 && left(target - 1) === 0 ? 1 : 0;
  };
  let cur = score();
  for (let it = 0; it < iters && cur > 0; it++) {
    const k = rng.int(L.trees.length);
    const spots = moveSpots(L, k);
    if (!spots.length) continue;
    const from = L.trees[k];
    L.trees[k] = rng.pick(spots);
    let ok = findSolutions(toPuzzle(L), 2).length === 1;
    let r = cur;
    if (ok) { r = score(); ok = r <= cur; }
    if (ok) cur = r; else L.trees[k] = from;
  }
  return cur === 0;
}

export function build(round: Round, rng: Rng): { puzzle: TnPuzzle; sol: string; layout: Layout } | null {
  const { n, trees } = SPEC[round];
  const L = place(n, trees, rng);
  if (!L) return null;
  const sol = Array.from({ length: n * n }, (_, i) => (L.tents.includes(i) ? '1' : '0')).join('');
  if (!makeUnique(L, sol, rng)) return null;
  return { puzzle: toPuzzle(L), sol, layout: L };
}

export const make: Maker = (round, rng) => {
  const b = build(round, rng);
  if (!b) return null;
  const { sol, layout } = b;
  if (round < 4 && !shape(layout, round, rng, round === 3 ? 80 : 60)) return null;
  const puzzle = toPuzzle(layout);
  if (!wellFormed(puzzle)) return null;
  const tr = logicSolve(puzzle, 4);
  if (!tr.solved) return null;
  const grade = gradeTrace(tr.steps);
  if (grade.tier !== round) return null;
  if (round === 4 && (grade.techniqueCounts['tn-assume'] ?? 0) > MAX_ASSUME) return null;
  // R2·R3: 그 단계 기법이 적어도 MIN_HARD 번 필요해야 (한 번 쓰고 끝나는 판은 너무 쉽다)
  const hard = tr.steps.filter((s) => s.level === round).length;
  if (round > 1 && round < 4 && hard < MIN_HARD) return null;
  const used = Object.entries(grade.techniqueCounts)
    .sort((a, b) => TECH[b[0] as TechId].level - TECH[a[0] as TechId].level)
    .map(([t, c]) => `${TECH[t as TechId].name} ${c}번`);
  return {
    puzzle,
    solution: sol,
    grade,
    explanation: `${puzzle.n}×${puzzle.n} 판, 나무 ${puzzle.trees.length}그루. 풀이에 쓴 기법: ${used.join(', ')}. 가장 어려운 단계는 ${josa(`'${TECH[grade.hardest as TechId].name}'`, '이에요', '예요')}.`,
    meta: { source: 'generated' },
  };
};
