import type { PlayModel, PuzzleRecord } from '../../core/types';
import { bit, CLASSIC, type Geo, geometryOf, parseGrid } from './grid';
import { basicCandidates } from './logic/techniques';
import type { SudokuPuzzle, SudokuSolution } from './validator';

export interface SudokuState {
  values: number[];
  /** 메모(후보) 비트마스크 */
  notes: number[];
  /** 후보 자동 채우기를 쓴 적이 있는가 (기록용) */
  autoCandidates: boolean;
}

export type SudokuMove =
  | { t: 'set'; cell: number; d: number }
  | { t: 'note'; cell: number; d: number }
  | { t: 'autofill' }
  | { t: 'setNotes'; cell: number; mask: number }
  | { t: 'eliminate'; items: { cell: number; digit: number }[] };

export type SudokuRecord = PuzzleRecord<SudokuPuzzle, SudokuSolution>;

export const givensOf = (rec: SudokuRecord) => parseGrid(rec.puzzle.grid);
/** 문제의 구조 (변형이면 대각선·짝수 칸·케이지 포함) */
export const geoOf = (rec: SudokuRecord): Geo => geometryOf(rec.puzzle);

export const sudokuModel: PlayModel<SudokuPuzzle, SudokuSolution, SudokuState, SudokuMove> = {
  init: (rec) => ({ values: givensOf(rec), notes: new Array(81).fill(0), autoCandidates: false }),
  apply(state, move, rec) {
    const givens = givensOf(rec);
    const geo = geoOf(rec);
    const values = state.values.slice();
    const notes = state.notes.slice();
    switch (move.t) {
      case 'set': {
        if (givens[move.cell]) return state;
        values[move.cell] = move.d;
        if (move.d) {
          notes[move.cell] = 0;
          for (const p of geo.peers[move.cell]) notes[p] &= ~bit(move.d); // 이웃 메모에서 자동으로 지움
        }
        return { ...state, values, notes };
      }
      case 'note': {
        if (givens[move.cell] || values[move.cell]) return state;
        notes[move.cell] ^= bit(move.d);
        return { ...state, notes };
      }
      case 'autofill': {
        const cands = basicCandidates(values, geo);
        for (let c = 0; c < 81; c++) notes[c] = values[c] ? 0 : cands[c];
        return { ...state, notes, autoCandidates: true };
      }
      case 'setNotes': {
        if (values[move.cell]) return state;
        notes[move.cell] = move.mask;
        return { ...state, notes };
      }
      case 'eliminate': {
        const cands = basicCandidates(values, geo);
        for (const { cell, digit } of move.items) {
          if (values[cell]) continue;
          if (!notes[cell]) notes[cell] = cands[cell];
          notes[cell] &= ~bit(digit);
        }
        return { ...state, notes };
      }
    }
  },
  check(rec, state) {
    const complete = state.values.every((v) => v > 0);
    return { complete, correct: complete && state.values.join('') === rec.solution };
  },
  solved: (rec) => ({ values: parseGrid(rec.solution), notes: new Array(81).fill(0), autoCandidates: false }),
};

/**
 * 규칙 위반 표시용 칸 (정답은 드러내지 않음): 같은 행·열·상자(·대각선·케이지)에 같은 숫자,
 * 짝수 칸의 홀수, 다 채운 케이지의 합 불일치.
 */
export function conflicts(values: number[], geo: Geo = CLASSIC): Set<number> {
  const out = new Set<number>();
  for (let c = 0; c < 81; c++) {
    if (!values[c]) continue;
    for (const p of geo.peers[c]) if (values[p] === values[c]) out.add(c);
    if (!(geo.allowed[c] & bit(values[c]))) out.add(c);
  }
  for (const cg of geo.cages) {
    if (cg.cells.every((c) => values[c]) && cg.cells.reduce((t, c) => t + values[c], 0) !== cg.sum) cg.cells.forEach((c) => out.add(c));
  }
  return out;
}
