/**
 * 슬리더링크 생성: 무작위 다각형(구멍·꼭짓점 맞닿음 없는 칸 묶음)의 테두리를 고리로 삼고,
 * 모든 칸에 단서를 쓴 뒤 무작위 순서로 하나씩 지워 본다.
 * 지운 뒤에도 라운드에 허용된 기법(R1 P1 / R2 ≤P2 / R3 ≤P3 / R4 ≤P3 다음 ≤P4)으로 끝까지 풀리면 지운 채로 둔다.
 * 사람 기법으로 끝까지 풀린다 = 해가 하나뿐이다 (모든 기법이 건전하므로). gen.ts 가 전수 탐색으로 한 번 더 확인한다.
 */
import type { Maker, Round } from '../../../core/types';
import type { Rng } from '../../../core/rng';
import { geoOf, type Geo } from './geo';
import { explain, gradeSlither, SIZES } from './kind';
import { isClosed, solveHuman } from './solver';
import type { SlitherPuzzle } from './types';

function edgesOfRegion(g: Geo, inside: Uint8Array): Int8Array {
  const ed = new Int8Array(g.ne);
  for (let e = 0; e < g.ne; e++) {
    const [a, b] = g.edgeCells[e];
    const ia = a >= 0 ? inside[a] : 0;
    const ib = b >= 0 ? inside[b] : 0;
    ed[e] = ia !== ib ? 1 : 2;
  }
  return ed;
}

/** 칸 묶음을 하나씩 키워 테두리가 고리 하나가 되도록 */
export function randomLoop(g: Geo, rng: Rng, frac: number): Int8Array | null {
  const inside = new Uint8Array(g.nc);
  const target = Math.max(3, Math.round(g.nc * frac));
  inside[rng.int(g.nc)] = 1;
  let size = 1;
  let fails = 0;
  while (size < target && fails < g.nc * 6) {
    // 테두리 바깥 후보
    // 이웃이 하나뿐인 칸을 더 자주 골라 가늘고 구불구불한 모양을 만든다 (덩어리 속 0 단서가 줄어든다)
    const cand: number[] = [];
    const wt: number[] = [];
    let total = 0;
    for (let x = 0; x < g.nc; x++) {
      if (inside[x]) continue;
      const r = Math.floor(x / g.w);
      const c = x % g.w;
      const k = (r > 0 ? inside[x - g.w] : 0) + (r + 1 < g.h ? inside[x + g.w] : 0) + (c > 0 ? inside[x - 1] : 0) + (c + 1 < g.w ? inside[x + 1] : 0);
      if (!k) continue;
      const wgt = k === 1 ? 4 : k === 2 ? 1.5 : 0.5;
      cand.push(x);
      wt.push(wgt);
      total += wgt;
    }
    if (!cand.length) break;
    let pick = rng.next() * total;
    let i = 0;
    while (i < cand.length - 1 && pick >= wt[i]) pick -= wt[i++];
    const x = cand[i];
    inside[x] = 1;
    if (isClosed(g, edgesOfRegion(g, inside))) size++;
    else {
      inside[x] = 0;
      fails++;
    }
  }
  if (size < target * 0.8) return null;
  const ed = edgesOfRegion(g, inside);
  return isClosed(g, ed) ? ed : null;
}

function cluesOf(g: Geo, ed: Int8Array): number[] {
  return g.cellEdges.map((es) => es.filter((e) => ed[e] === 1).length);
}

/** R4 에서 허용하는 '가정과 모순' 횟수 (많으면 30분 안에 풀기 어렵다) */
const MAX_ASSUME = 10;

const str = (cl: number[]) => cl.map((n) => (n < 0 ? '.' : String(n))).join('');

/** 시간 예산을 넘기면 null (그 시도는 버린다) */
function reduce(w: number, h: number, clues: number[] | null, order: number[], level: number, deadline: number, maxAssume = 99): number[] | null {
  if (!clues) return null;
  const cur = clues.slice();
  for (const x of order) {
    if (cur[x] < 0) continue;
    if (Date.now() > deadline) return null;
    const keep = cur[x];
    cur[x] = -1;
    const r = solveHuman({ w, h, clues: str(cur) }, level);
    if (!r.solved || (r.counts['sl-assume'] ?? 0) > maxAssume) cur[x] = keep;
  }
  return cur;
}

export const make: Maker = (round: Round, rng: Rng) => {
  const [w, h] = SIZES[round];
  const g = geoOf(w, h);
  const ed = randomLoop(g, rng, 0.42 + rng.next() * 0.2);
  if (!ed) return null;
  const full = cluesOf(g, ed);
  const order = rng.shuffle(Array.from({ length: g.nc }, (_, i) => i));
  const deadline = Date.now() + (round === 4 ? 9000 : 5000);
  let clues: number[] | null;
  if (round === 4) {
    clues = reduce(w, h, full, order, 3, deadline);
    clues = reduce(w, h, clues, rng.shuffle(order.slice()), 4, deadline, MAX_ASSUME);
  } else {
    clues = reduce(w, h, full, order, round, deadline);
  }
  if (!clues) return null;
  const puzzle: SlitherPuzzle = { w, h, clues: str(clues) };
  const grade = gradeSlither(puzzle);
  if (!grade || grade.tier !== round) return null;
  // R4: 가정이 너무 많이 필요한 판은 30분 안에 풀기 어렵다
  if (round === 4 && (grade.techniqueCounts['sl-assume'] ?? 0) > MAX_ASSUME) return null;
  const solution = Array.from(ed, (v) => (v === 1 ? '1' : '0')).join('');
  return {
    puzzle,
    solution,
    grade,
    explanation: explain(grade),
    meta: { source: 'generated', note: `${w}x${h} clues=${clues.filter((n) => n >= 0).length}` },
  };
};
