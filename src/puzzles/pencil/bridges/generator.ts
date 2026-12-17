/**
 * 브릿지 생성: 섬 하나에서 시작해 기존 섬에서 직선으로 다리를 뻗어 새 섬을 만들고(섬끼리 맞닿지 않게, 다리를 가로지르지 않게),
 * 마지막에 서로 보이는 섬 쌍 일부에 다리를 더 놓아 고리를 만든다. 섬 숫자 = 놓인 다리 수.
 * 전수 탐색으로 해가 하나뿐인지 확인하고, 사람 기법 등급이 라운드와 맞는 것만 남긴다.
 */
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { explain, gradeBridges, SIZES } from './kind';
import { countSolutionsB, geoOf } from './logic';
import type { BridgesPuzzle } from './types';

const DIRS: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

interface Layout {
  islands: [number, number][];
  bridges: Map<string, number>;
}

function layout(size: number, target: number, rng: Rng, pDouble: number, pExtra: number): Layout | null {
  const N = size * size;
  // -1 빈칸, -2 다리, 0 이상 섬 번호
  const grid = new Int32Array(N).fill(-1);
  const islands: [number, number][] = [];
  const bridges = new Map<string, number>();
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const free = (r: number, c: number) => r >= 0 && c >= 0 && r < size && c < size && grid[r * size + c] === -1;
  const lonely = (r: number, c: number) =>
    DIRS.every(([dr, dc]) => {
      const rr = r + dr;
      const cc = c + dc;
      return rr < 0 || cc < 0 || rr >= size || cc >= size || grid[rr * size + cc] < 0;
    });
  const r0 = rng.int(size);
  const c0 = rng.int(size);
  grid[r0 * size + c0] = 0;
  islands.push([r0, c0]);
  for (let tries = 0; islands.length < target && tries < 3000; tries++) {
    const i = rng.int(islands.length);
    const [dr, dc] = DIRS[rng.int(4)];
    const len = 2 + rng.int(Math.max(1, Math.min(5, Math.floor(size / 2))));
    const [r, c] = islands[i];
    let ok = true;
    for (let k = 1; k < len && ok; k++) if (!free(r + dr * k, c + dc * k)) ok = false;
    const tr = r + dr * len;
    const tc = c + dc * len;
    if (!ok || !free(tr, tc) || !lonely(tr, tc)) continue;
    // 새 섬이 다른 섬 사이 '보이는 줄' 위에 있어도 괜찮다 (쌍은 최종 배치로 다시 계산)
    for (let k = 1; k < len; k++) grid[(r + dr * k) * size + c + dc * k] = -2;
    const j = islands.length;
    grid[tr * size + tc] = j;
    islands.push([tr, tc]);
    bridges.set(key(i, j), rng.next() < pDouble ? 2 : 1);
  }
  if (islands.length < target) return null;
  // 고리 만들기: 사이가 비어 있는 이웃 쌍에 다리 추가
  for (let i = 0; i < islands.length; i++) {
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const [r, c] = islands[i];
      let k = 1;
      while (free(r + dr * k, c + dc * k)) k++;
      const rr = r + dr * k;
      const cc = c + dc * k;
      if (rr >= size || cc >= size || k < 2) continue;
      const j = grid[rr * size + cc];
      if (j < 0 || bridges.has(key(i, j)) || rng.next() >= pExtra) continue;
      for (let t = 1; t < k; t++) grid[(r + dr * t) * size + c + dc * t] = -2;
      bridges.set(key(i, j), rng.next() < pDouble ? 2 : 1);
    }
  }
  return { islands, bridges };
}

const PARAMS: Record<Round, { pDouble: number; pExtra: number }> = {
  1: { pDouble: 0.45, pExtra: 0.15 },
  2: { pDouble: 0.35, pExtra: 0.3 },
  3: { pDouble: 0.3, pExtra: 0.4 },
  4: { pDouble: 0.3, pExtra: 0.45 },
};

export const make: Maker = (round: Round, rng: Rng) => {
  const { size, islands: [lo, hi] } = SIZES[round];
  const target = lo + rng.int(hi - lo + 1);
  const L = layout(size, target, rng, PARAMS[round].pDouble, PARAMS[round].pExtra);
  if (!L) return null;
  const need = new Array(L.islands.length).fill(0);
  for (const [k, v] of L.bridges) {
    const [a, b] = k.split('-').map(Number);
    need[a] += v;
    need[b] += v;
  }
  // 행 우선 정렬
  const order = L.islands.map((_, i) => i).sort((a, b) => L.islands[a][0] - L.islands[b][0] || L.islands[a][1] - L.islands[b][1]);
  const newId = new Map(order.map((old, k) => [old, k]));
  const puzzle: BridgesPuzzle = { w: size, h: size, islands: order.map((i) => [L.islands[i][0], L.islands[i][1], need[i]]) };
  const g = geoOf(puzzle);
  const solution = g.pairs.map(() => 0);
  for (const [k, v] of L.bridges) {
    const [a, b] = k.split('-').map((x) => newId.get(Number(x))!);
    const p = g.pairs.findIndex((pp) => (pp.a === a && pp.b === b) || (pp.a === b && pp.b === a));
    if (p < 0) return null;
    solution[p] = v;
  }
  if (countSolutionsB(puzzle, 2) !== 1) return null;
  const grade = gradeBridges(puzzle);
  if (!grade || grade.tier !== round) return null;
  return {
    puzzle,
    solution,
    grade,
    explanation: explain(grade),
    meta: { source: 'generated', note: `${size}x${size} islands=${puzzle.islands.length}` },
  };
};
