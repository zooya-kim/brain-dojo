import type { PlayModel, PuzzleRecord } from '../../core/types';
import { cluesOf, type NonogramPuzzle, type NonogramSolution, parseSolution } from './types';

/** 칸: 0 = 미정, -1 = X(빈칸 표시), 1..k = 색 */
export interface NonogramState {
  cells: number[];
  /** '가정해 보기' 중이면 시작할 때의 판. 돌아가기를 누르면 이 판으로 되돌린다 */
  base?: number[];
}

/** 한 번의 칠하기(드래그 한 번)가 한 수 */
export type NonogramMove =
  | { t: 'paint'; cells: number[]; v: number }
  | { t: 'set'; items: [number, number][] }
  /** 가정 시작 / 시작한 때로 돌아가기 / 칠한 칸을 남기고 끝내기 */
  | { t: 'trial'; do: 'start' | 'revert' | 'keep' };

export type NonogramRecord = PuzzleRecord<NonogramPuzzle, NonogramSolution>;

export const nonogramModel: PlayModel<NonogramPuzzle, NonogramSolution, NonogramState, NonogramMove> = {
  init: (rec) => ({ cells: new Array(rec.puzzle.width * rec.puzzle.height).fill(0) }),
  apply(state, move) {
    if (move.t === 'trial') {
      if (move.do === 'start') return state.base ? state : { cells: state.cells, base: state.cells };
      if (!state.base) return state;
      return { cells: move.do === 'revert' ? state.base : state.cells };
    }
    const cells = state.cells.slice();
    if (move.t === 'paint') for (const i of move.cells) cells[i] = move.v;
    else for (const [i, v] of move.items) cells[i] = v;
    return state.base ? { cells, base: state.base } : { cells };
  },
  check(rec, state) {
    const sol = parseSolution(rec.solution);
    const filled = state.cells.filter((v) => v > 0).length;
    const target = sol.filter((v) => v > 0).length;
    const correct = sol.every((v, i) => (v > 0 ? state.cells[i] === v : state.cells[i] <= 0));
    return { complete: correct || filled >= target, correct };
  },
  solved: (rec) => ({ cells: parseSolution(rec.solution).map((v) => (v > 0 ? v : -1)) }),
};

/** 플레이어가 칠한 모양이 단서와 맞는 줄 (단서를 흐리게 표시) */
export function lineDone(p: NonogramPuzzle, cells: number[], line: number): boolean {
  const vals = line < p.height
    ? cells.slice(line * p.width, line * p.width + p.width)
    : Array.from({ length: p.height }, (_, r) => cells[r * p.width + line - p.height]);
  const clue = line < p.height ? p.rows[line] : p.cols[line - p.height];
  return JSON.stringify(cluesOf(vals.map((v) => (v > 0 ? v : 0)))) === JSON.stringify(clue);
}
