/**
 * 라이트 아웃 논리: 누르기 적용과 GF(p) 선형대수 풀이 (p = 2: 켜짐/꺼짐, p = 3: 3단계 밝기).
 *
 * 칸 j 를 x_j 번 누르면 칸 i 의 밝기는 b_i + Σ_j A[i][j]·x_j (mod p) 가 된다.
 * 모두 끄려면 A·x ≡ −b (mod p). 누르는 순서는 상관없고 같은 칸을 p 번 누르면 제자리이므로
 * x_j ∈ {0..p−1} 만 보면 된다. 해 공간 = 특수해 + 영공간 → 영공간을 모두 훑어 누른 횟수 합이 가장 작은 해를 고른다.
 */
import type { LightsPuzzle, LightsSpec } from './types';

export function neighbors(spec: LightsSpec, i: number): number[] {
  const n = spec.size;
  const r = Math.floor(i / n);
  const c = i % n;
  const d = spec.mode === 'x' ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const out = [i];
  for (const [dr, dc] of d) {
    const rr = r + dr;
    const cc = c + dc;
    if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
  }
  return out;
}

export function press(spec: LightsSpec, board: readonly number[], i: number): number[] {
  const next = board.slice();
  for (const j of neighbors(spec, i)) next[j] = (next[j] + 1) % spec.states;
  return next;
}

export const isDark = (board: readonly number[]) => board.every((v) => v === 0);

const inv = (a: number, p: number) => (p === 2 ? 1 : a === 1 ? 1 : 2); // p ∈ {2,3}

interface Reduced {
  /** 특수해 (자유 변수 0) */
  base: number[];
  /** 영공간 기저 */
  kernel: number[][];
}

function reduce(spec: LightsSpec, board: readonly number[]): Reduced | null {
  const N = spec.size * spec.size;
  const p = spec.states;
  // M[r] = [A[r][0..N-1] | −b_r]
  const M: number[][] = [];
  for (let r = 0; r < N; r++) M.push(new Array(N + 1).fill(0));
  for (let j = 0; j < N; j++) for (const r of neighbors(spec, j)) M[r][j] = 1;
  for (let r = 0; r < N; r++) M[r][N] = (p - (board[r] % p)) % p;
  const pivots: number[] = [];
  let row = 0;
  for (let col = 0; col < N && row < N; col++) {
    let pr = -1;
    for (let r = row; r < N; r++) if (M[r][col] !== 0) { pr = r; break; }
    if (pr < 0) continue;
    [M[row], M[pr]] = [M[pr], M[row]];
    const f = inv(M[row][col], p);
    for (let k = col; k <= N; k++) M[row][k] = (M[row][k] * f) % p;
    for (let r = 0; r < N; r++) {
      if (r === row || M[r][col] === 0) continue;
      const m = M[r][col];
      for (let k = col; k <= N; k++) M[r][k] = (((M[r][k] - m * M[row][k]) % p) + p) % p;
    }
    pivots.push(col);
    row++;
  }
  // 모순 (0 = 상수) 이면 풀 수 없음
  for (let r = row; r < N; r++) if (M[r][N] !== 0) return null;
  const base = new Array(N).fill(0);
  pivots.forEach((c, r) => (base[c] = M[r][N]));
  const isPivot = new Set(pivots);
  const kernel: number[][] = [];
  for (let f = 0; f < N; f++) {
    if (isPivot.has(f)) continue;
    const v = new Array(N).fill(0);
    v[f] = 1;
    pivots.forEach((c, r) => (v[c] = (p - M[r][f]) % p));
    kernel.push(v);
  }
  return { base, kernel };
}

export interface MinSolution {
  /** 칸마다 누를 횟수 (0..p−1) */
  counts: number[];
  total: number;
  /** 최소 해의 개수 (같은 최소 횟수인 서로 다른 누르기 조합) */
  ties: number;
}

/** 지금 판을 모두 끄는 가장 적은 누르기. 풀 수 없으면 null */
export function minSolve(spec: LightsSpec, board: readonly number[]): MinSolution | null {
  const red = reduce(spec, board);
  if (!red) return null;
  const p = spec.states;
  const k = red.kernel.length;
  const combos = p ** k;
  if (combos > 1 << 20) throw new Error(`영공간이 너무 큼: ${p}^${k}`);
  let best: number[] | null = null;
  let bestW = Infinity;
  let ties = 0;
  const t = new Array(k).fill(0);
  for (let it = 0; it < combos; it++) {
    let x = it;
    for (let q = 0; q < k; q++) { t[q] = x % p; x = Math.floor(x / p); }
    const v = red.base.slice();
    for (let q = 0; q < k; q++) {
      if (!t[q]) continue;
      const kv = red.kernel[q];
      for (let j = 0; j < v.length; j++) if (kv[j]) v[j] = (v[j] + t[q] * kv[j]) % p;
    }
    const w = v.reduce((a, b) => a + b, 0);
    if (w < bestW) { bestW = w; best = v; ties = 1; } else if (w === bestW) ties++;
  }
  return best ? { counts: best, total: bestW, ties } : null;
}

/** 누르기 횟수 → 누를 칸 목록(행 우선, 여러 번이면 반복) */
export const countsToPresses = (counts: readonly number[]) => counts.flatMap((c, i) => new Array(c).fill(i) as number[]);

export const kernelDim = (spec: LightsSpec) => reduce(spec, new Array(spec.size * spec.size).fill(0))!.kernel.length;

export const specOf = (p: LightsPuzzle): LightsSpec => ({ size: p.size, mode: p.mode, states: p.states });

export const cellName = (size: number, i: number) => `${Math.floor(i / size) + 1}행 ${(i % size) + 1}열`;
