/**
 * 슬라이딩 퍼즐 생성.
 *  - 8퍼즐: 목표에서 BFS 로 전체 181,440 배치의 거리표를 만든 뒤 원하는 거리의 배치를 고른다.
 *  - 15퍼즐: 목표에서 무작위로 흩은 뒤 IDA* 로 최소 수를 구해 범위 안이고 빨리 풀리는 것만 남긴다.
 */
import type { Maker, Round } from '../../../core/types';
import type { Rng } from '../../../core/rng';
import { def, RANGES } from './kind';
import { goalOf, idaStar, neighborsOf } from './logic';
import type { SlidingPuzzle } from './types';

let byDist: string[][] | null = null;
function table8(): string[][] {
  if (byDist) return byDist;
  const start = goalOf(3).join('');
  const dist = new Map<string, number>([[start, 0]]);
  const out: string[][] = [[start]];
  let frontier = [start];
  let d = 0;
  while (frontier.length) {
    const next: string[] = [];
    for (const s of frontier) {
      const b = s.indexOf('0');
      for (const nb of neighborsOf(b, 3)) {
        const a = s.split('');
        [a[b], a[nb]] = [a[nb], a[b]];
        const k = a.join('');
        if (dist.has(k)) continue;
        dist.set(k, d + 1);
        next.push(k);
      }
    }
    d++;
    if (next.length) out.push(next);
    frontier = next;
  }
  byDist = out;
  return out;
}

function scramble15(rng: Rng, len: number): number[] {
  const t = goalOf(4);
  let prev = -1;
  for (let k = 0; k < len; k++) {
    const b = t.indexOf(0);
    const opts = neighborsOf(b, 4).filter((x) => x !== prev);
    const nb = rng.pick(opts);
    t[b] = t[nb];
    t[nb] = 0;
    prev = b;
  }
  return t;
}

const NODE_BUDGET = 4_000_000;

export const make: Maker = (round: Round, rng) => {
  const [lo, hi] = RANGES[round];
  let tiles: number[];
  if (round <= 2) {
    const tb = table8();
    const d = lo + rng.int(hi - lo + 1);
    tiles = rng.pick(tb[d]).split('').map(Number);
  } else {
    tiles = scramble15(rng, round === 3 ? 34 + rng.int(30) : 70 + rng.int(120));
  }
  const res = idaStar(tiles, round <= 2 ? 3 : 4, NODE_BUDGET);
  if (!res || res.path.length < lo || res.path.length > hi) return null;
  const puzzle: SlidingPuzzle = { size: round <= 2 ? 3 : 4, tiles, optimal: res.path.length };
  const grade = def.grader.grade(puzzle);
  if (!grade || grade.tier !== round) return null;
  const first = res.path.slice(0, 4).join('·');
  const explanation =
    `최소 ${res.path.length}수 풀이가 있어요 (처음 몇 수: ${first} …, 전체 순서는 판 아래에 있어요). ` +
    (puzzle.size === 4
      ? '사람이 풀 때는 윗줄과 왼쪽 열부터 차례로 고정해 판을 줄여 나가면 수는 늘어도 확실하게 맞출 수 있습니다.'
      : '이미 맞춘 타일을 되도록 건드리지 않고, 윗줄 → 왼쪽 열 → 나머지 순서로 맞추면 길을 잃지 않아요.');
  return { puzzle, solution: res.path, grade, explanation, meta: { source: 'generated', note: `opt=${res.path.length} nodes=${res.nodes}` } };
};
