/**
 * 숫자 연산 등급 기준 (퍼즐 JSON 만으로 결정):
 *  R1: 수 4개·목표 24, 서로 다른 해가 정확히 3개, 정수만 거치는 해가 있다
 *  R2: 수 4개·목표 24, 서로 다른 해가 1~2개, 정수만 거치는 해가 있다, 덧셈·뺄셈만으로 되는 해는 없다
 *  R3: 수 4개·목표 24, 모든 해가 분수(정수가 아닌 중간값)를 거친다
 *  R4: 수 5개·목표 24가 아닌 10~100, 해 1~3개, 모든 해가 분수 또는 100을 넘는 중간값을 거친다
 * 모든 수의 합이나 곱이 바로 목표인 문제는 너무 쉬워 제외한다.
 * "서로 다른 해" = 덧셈·뺄셈 항, 곱셈·나눗셈 인수를 정렬해 정규화한 식이 다른 것.
 */
import type { GradeResult, Round } from '../../../core/types';
import { solve, type Solution } from './logic';
import type { ArithPuzzle } from './types';

export interface ArithAnalysis {
  solutions: Solution[];
  tier: Round | null;
  hardest: string;
  score: number;
}

const validNums = (p: ArithPuzzle) =>
  Array.isArray(p.nums) && p.nums.every((n) => Number.isInteger(n) && n >= 1 && n <= 13) && Number.isInteger(p.target);

const cache = new Map<string, ArithAnalysis>();

export function analyze(p: ArithPuzzle): ArithAnalysis {
  const k = `${p.nums.join(',')}=${p.target}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const out = analyzeRaw(p);
  if (cache.size > 200) cache.clear();
  cache.set(k, out);
  return out;
}

function analyzeRaw(p: ArithPuzzle): ArithAnalysis {
  if (!validNums(p) || (p.nums.length !== 4 && p.nums.length !== 5)) return { solutions: [], tier: null, hardest: 'invalid', score: 0 };
  const solutions = solve(p.nums, p.target);
  const n = solutions.length;
  const best = solutions[0];
  const none = { solutions, tier: null, hardest: 'none', score: 0 };
  if (!n) return none;
  // 모든 수를 그냥 더하거나 곱하면 되는 문제는 너무 쉬워서 내지 않는다
  if (p.nums.reduce((s, x) => s + x, 0) === p.target || p.nums.reduce((s, x) => s * x, 1) === p.target) return none;
  const divs = best.expr.split('÷').length - 1;
  const minus = best.expr.split('-').length - 1;
  const anyInt = solutions.some((s) => s.intOnly);
  const anyEasy = solutions.some((s) => s.easy);
  if (p.nums.length === 5) {
    if (p.target === 24 || p.target < 10 || p.target > 100 || anyEasy || n > 3) return none;
    return { solutions, tier: 4, hardest: anyInt ? 'big-intermediate' : 'fraction', score: 10 * (3 - n) + (anyInt ? 0 : 5) + divs };
  }
  if (p.target !== 24) return none;
  if (!anyInt) return { solutions, tier: 3, hardest: 'fraction', score: 10 * (2 - Math.min(n, 2)) + divs + minus };
  if (n === 3) return { solutions, tier: 1, hardest: 'integer', score: divs * 3 + minus + (best.easy ? 0 : 5) };
  // R2 는 더하기·빼기만으로 되는 해가 없어야 한다
  if (n <= 2 && solutions.every((s) => /[×÷]/.test(s.expr))) return { solutions, tier: 2, hardest: 'integer', score: 10 * (2 - n) + divs * 3 + minus + (best.easy ? 0 : 5) };
  return none;
}

export function gradeArith(p: ArithPuzzle): GradeResult | null {
  const a = analyze(p);
  if (!a.tier) return null;
  return { tier: a.tier, hardest: a.hardest, techniqueCounts: { solutions: a.solutions.length }, score: a.score };
}
