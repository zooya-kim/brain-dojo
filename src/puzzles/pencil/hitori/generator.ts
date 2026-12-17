/**
 * 히토리 생성:
 *  1) 무작위 라틴 방진(행·열마다 1..n 한 번씩)을 만든다.
 *  2) 칠할 칸을 고른다: 서로 붙지 않고 흰 칸이 한 덩어리로 남도록.
 *  3) 칠할 칸의 숫자를 같은 행이나 열의 흰 칸 숫자 하나로 바꾼다 (그래서 반드시 칠해야 하는 칸이 된다).
 *  4) 사람 기법으로 끝까지 풀리고(= 유일해) 등급이 라운드와 같을 때만 채택.
 */
import type { Maker, Round } from '../../../core/types';
import type { Rng } from '../../../core/rng';
import { gradeHitori, logicSolve } from './logic';
import { explain } from './text';
import type { HitoriPuzzle } from './types';

export const SPEC: Record<Round, { n: number; shade: [number, number] }> = {
  1: { n: 5, shade: [0.26, 0.34] },
  2: { n: 7, shade: [0.26, 0.33] },
  3: { n: 9, shade: [0.27, 0.33] },
  4: { n: 12, shade: [0.27, 0.32] },
};

export function latinSquare(n: number, rng: Rng): number[] {
  for (let attempt = 0; attempt < 50; attempt++) {
    const g = new Array(n * n).fill(0);
    let ok = true;
    for (let r = 0; r < n && ok; r++) {
      // 한 줄씩: 열마다 아직 안 쓴 숫자 중에서 고르는 완전 매칭을 무작위 순서로 찾는다
      const usedCol: Set<number>[] = Array.from({ length: n }, (_, c) => new Set(Array.from({ length: r }, (_, rr) => g[rr * n + c])));
      const row = new Array(n).fill(0);
      const usedVal = new Set<number>();
      let steps = 0;
      const fill = (c: number): boolean => {
        if (c === n) return true;
        if (++steps > 4000) return false;
        for (const v of rng.shuffle(Array.from({ length: n }, (_, i) => i + 1))) {
          if (usedVal.has(v) || usedCol[c].has(v)) continue;
          usedVal.add(v);
          row[c] = v;
          if (fill(c + 1)) return true;
          usedVal.delete(v);
        }
        return false;
      };
      if (!fill(0)) ok = false;
      else for (let c = 0; c < n; c++) g[r * n + c] = row[c];
    }
    if (ok) return g;
  }
  // 거의 일어나지 않음: 순환 방진을 섞는다
  const rows = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  const cols = rng.shuffle(Array.from({ length: n }, (_, i) => i));
  const sym = rng.shuffle(Array.from({ length: n }, (_, i) => i + 1));
  return Array.from({ length: n * n }, (_, i) => sym[(rows[Math.floor(i / n)] + cols[i % n]) % n]);
}

function nbsOf(n: number, i: number): number[] {
  const r = Math.floor(i / n), c = i % n;
  const a: number[] = [];
  if (r > 0) a.push(i - n);
  if (c > 0) a.push(i - 1);
  if (c < n - 1) a.push(i + 1);
  if (r < n - 1) a.push(i + n);
  return a;
}

/** 서로 붙지 않고 흰 칸이 이어지는 칠할 칸 집합 */
export function shadePattern(n: number, rng: Rng, frac: number): number[] {
  const N = n * n;
  const sh = new Array(N).fill(0);
  const target = Math.round(N * frac);
  let count = 0;
  const connectedWithout = (x: number) => {
    const s = x === 0 ? 1 : 0;
    const seen = new Uint8Array(N);
    seen[s] = 1;
    const q = [s];
    for (let qi = 0; qi < q.length; qi++) for (const y of nbsOf(n, q[qi])) if (!seen[y] && y !== x && !sh[y]) { seen[y] = 1; q.push(y); }
    return q.length === N - count - 1;
  };
  for (const x of rng.shuffle(Array.from({ length: N }, (_, i) => i))) {
    if (count >= target) break;
    if (nbsOf(n, x).some((y) => sh[y])) continue;
    if (!connectedWithout(x)) continue;
    sh[x] = 1;
    count++;
  }
  return sh;
}

export function makePuzzle(round: Round, rng: Rng): { puzzle: HitoriPuzzle; solution: number[] } | null {
  const { n, shade } = SPEC[round];
  const grid = latinSquare(n, rng);
  const sol = shadePattern(n, rng, shade[0] + rng.next() * (shade[1] - shade[0]));
  for (let i = 0; i < n * n; i++) {
    if (!sol[i]) continue;
    const r = Math.floor(i / n), c = i % n;
    const src: number[] = [];
    for (let k = 0; k < n; k++) {
      if (!sol[r * n + k]) src.push(r * n + k);
      if (!sol[k * n + c]) src.push(k * n + c);
    }
    grid[i] = grid[rng.pick(src)];
  }
  const puzzle: HitoriPuzzle = { n, grid };
  const lv = Math.min(round, 3);
  // 사람 기법으로 끝까지 풀리면 해가 하나뿐이다 (모든 추론이 건전하므로)
  const res = logicSolve(puzzle, undefined, lv);
  if (res.solved) return res.k.every((v, i) => v === sol[i]) ? { puzzle, solution: sol } : null;
  if (round === 4) {
    const r4 = logicSolve(puzzle, res.k, 4);
    if (r4.solved && r4.k.every((v, i) => v === sol[i])) return { puzzle, solution: sol };
  }
  return null;
}

export const make: Maker = (round, rng) => {
  const m = makePuzzle(round, rng);
  if (!m) return null;
  const grade = gradeHitori(m.puzzle);
  if (!grade || grade.tier !== round) return null;
  return { puzzle: m.puzzle, solution: m.solution, grade, meta: { source: 'generated' }, explanation: explain(m.puzzle, grade) };
};
