/**
 * 슬라이딩 퍼즐: 빈칸 옆 타일을 밀어 1부터 차례로 맞춘다. 몇 수를 쓰든 맞추면 정답 (최적 수는 비교용으로 보여 준다).
 *
 * 등급 (IDA* + 맨해튼·선형 충돌로 구한 진짜 최소 이동 수 기준):
 *   R1 8퍼즐(3×3)  최소 14~18수
 *   R2 8퍼즐(3×3)  최소 20~24수
 *   R3 15퍼즐(4×4) 최소 28~33수
 *   R4 15퍼즐(4×4) 최소 40~46수
 *
 * 해의 유일성: 이동 수와 상관없이 맞추면 정답인 이동형 퍼즐이므로, countSolutions 는
 * "풀 수 있는 배치이고 저장된 최소 수(optimal)가 IDA* 로 구한 진짜 최소와 같다"면 1 을 돌려준다.
 */
import { josa } from '../../../core/korean';
import type { CheckResult, Grader, GradeResult, Hint, HintProvider, PlayModel, PuzzleRecord, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../common/def';
import {
  arrowOf, heuristic, idaStar, isGoal, isPermutation, isSolvable, moveTile, neighborsOf, optimalLength, slideFrom, weightedAStar,
} from './logic';
import type { SlidingMove, SlidingPuzzle, SlidingSolution, SlidingState } from './types';

type Rec = PuzzleRecord<SlidingPuzzle, SlidingSolution>;

export const RANGES: Record<Round, [number, number]> = { 1: [14, 18], 2: [20, 24], 3: [28, 33], 4: [40, 46] };

export function tierOf(size: number, opt: number): Round | null {
  for (const r of [1, 2, 3, 4] as Round[]) {
    if ((r <= 2 ? 3 : 4) !== size) continue;
    const [lo, hi] = RANGES[r];
    if (opt >= lo && opt <= hi) return r;
  }
  return null;
}

const wellFormed = (p: SlidingPuzzle) => (p.size === 3 || p.size === 4) && isPermutation(p.tiles, p.size);

const validator: Validator<SlidingPuzzle, SlidingSolution> = {
  countSolutions: (p) => {
    if (!wellFormed(p) || !isSolvable(p.tiles, p.size) || isGoal(p.tiles)) return 0;
    return optimalLength(p.tiles, p.size) === p.optimal ? 1 : 0;
  },
  isSolution: (p, s) => {
    if (!wellFormed(p) || !Array.isArray(s) || s.length !== p.optimal) return false;
    let t: number[] | null = p.tiles;
    for (const tile of s) {
      t = moveTile(t, p.size, tile);
      if (!t) return false;
    }
    return isGoal(t);
  },
};

const grader: Grader<SlidingPuzzle> = {
  grade: (p): GradeResult | null => {
    if (!wellFormed(p) || !isSolvable(p.tiles, p.size)) return null;
    const opt = optimalLength(p.tiles, p.size);
    if (opt === null) return null;
    const tier = tierOf(p.size, opt);
    if (!tier) return null;
    return {
      tier,
      hardest: p.size === 3 ? '8-puzzle' : '15-puzzle',
      techniqueCounts: { optimal: opt },
      // 최소 수가 같으면 휴리스틱이 낮게 보는(=겉보기보다 꼬인) 판이 더 어렵다
      score: opt * 100 + (opt - heuristic(p.tiles, p.size)),
    };
  },
};

const model: PlayModel<SlidingPuzzle, SlidingSolution, SlidingState, SlidingMove> = {
  init: (rec) => ({ tiles: rec.puzzle.tiles.slice(), moves: 0 }),
  apply: (st, m, rec) => {
    if (m?.t !== 'tap' || !Number.isInteger(m.cell)) return st;
    const r = slideFrom(st.tiles, rec.puzzle.size, m.cell);
    if (!r) return st;
    return { tiles: r.tiles, moves: st.moves + r.moved.length };
  },
  check: (_rec, st): CheckResult => {
    const done = isGoal(st.tiles);
    return { complete: done, correct: done };
  },
  solved: (rec) => {
    let t = rec.puzzle.tiles.slice();
    for (const tile of rec.solution) t = moveTile(t, rec.puzzle.size, tile) ?? t;
    return { tiles: t, moves: rec.solution.length };
  },
};

/** 다음 한 수: 저장된 최적 경로 위면 그대로, 아니면 예산 안의 IDA*, 그래도 안 되면 가중 A*·탐욕 */
export function nextMove(rec: Rec, tiles: readonly number[]): { tile: number; exact: boolean; left: number | null } | null {
  const { size } = rec.puzzle;
  if (isGoal(tiles)) return null;
  const key = tiles.join(',');
  let t = rec.puzzle.tiles.slice();
  for (let k = 0; k < rec.solution.length; k++) {
    if (t.join(',') === key) return { tile: rec.solution[k], exact: true, left: rec.solution.length - k };
    t = moveTile(t, size, rec.solution[k]) ?? t;
  }
  const ida = idaStar(tiles, size, size === 3 ? 5_000_000 : 1_500_000);
  if (ida && ida.path.length) return { tile: ida.path[0], exact: true, left: ida.path.length };
  const wa = weightedAStar(tiles, size, 2, 60_000);
  if (wa && wa.length) return { tile: wa[0], exact: false, left: null };
  // 마지막 대안: 휴리스틱이 가장 작아지는 이웃
  const b = tiles.indexOf(0);
  let best = -1, bestH = Infinity;
  for (const nb of neighborsOf(b, size)) {
    const next = moveTile(tiles, size, tiles[nb])!;
    const h = heuristic(next, size);
    if (h < bestH) { bestH = h; best = tiles[nb]; }
  }
  return best > 0 ? { tile: best, exact: false, left: null } : null;
}

const hints: HintProvider<SlidingPuzzle, SlidingSolution, SlidingState, SlidingMove> = {
  next: (rec, st): Hint<SlidingMove> | null => {
    const { size } = rec.puzzle;
    const nm = nextMove(rec, st.tiles);
    if (!nm) return null;
    const cell = st.tiles.indexOf(nm.tile);
    const around = neighborsOf(st.tiles.indexOf(0), size);
    const left = nm.left !== null ? `지금 판에서 최소 ${nm.left}수면 맞출 수 있어요.` : '지금 판은 아직 정리할 타일이 꽤 남았어요.';
    const method = size === 3
      ? '목표 자리에서 먼 타일을 빈칸 쪽으로 데려오되, 이미 맞춘 타일은 되도록 건드리지 마세요. 1·2·3 윗줄 → 4·7 왼쪽 열 → 나머지 순서가 손으로 풀기 쉬운 길이에요.'
      : '15퍼즐은 윗줄(1~4) → 왼쪽 열(5·9·13) → 남은 3×3 순서로 맞추는 것이 기본이에요. 줄 끝 두 타일(예: 3·4)은 함께 세워 두었다가 한 번에 넣으세요.';
    const arrow = arrowOf(st.tiles, size, nm.tile);
    const tileWord = josa(`${nm.tile}번 타일`, '을', '를');
    return {
      kind: 'deduction',
      level1: { text: `빈칸 바로 옆 타일 중 하나를 움직일 차례예요. ${left}`, mark: { cells: around } },
      level2: { text: method, mark: { cells: around } },
      level3: {
        text: nm.exact
          ? `${tileWord} ${arrow} 방향으로 옮기세요. 최적 풀이의 다음 수예요.`
          : `${tileWord} ${arrow} 방향으로 옮겨 보세요. 계산 시간이 짧아 최적인지는 확인하지 못했지만 좋은 수예요.`,
        mark: { cells: [cell] },
        apply: { t: 'tap', cell },
      },
    };
  },
};

export const def: BrainDef = {
  type: 'sliding',
  nameKo: '슬라이딩 퍼즐',
  rulesKo: [
    '빈칸 옆의 타일을 눌러 빈칸으로 밀어 넣습니다. 빈칸과 같은 줄의 타일을 누르면 사이의 타일이 한꺼번에 밀려요.',
    '1부터 차례로 왼쪽 위에서 오른쪽 아래로 늘어놓고, 빈칸이 오른쪽 아래 끝에 오면 완성입니다.',
    '몇 수가 걸려도 맞추면 정답이에요. 최소 수는 비교용으로 보여 줍니다. PC에서는 방향키로도 움직일 수 있어요.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
