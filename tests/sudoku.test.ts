import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord, Round } from '../src/core/types';
import { makeSudoku } from '../src/puzzles/sudoku/generator';
import { ALL, bit, parseGrid } from '../src/puzzles/sudoku/grid';
import { sudokuHints } from '../src/puzzles/sudoku/hints';
import { logicSolve } from '../src/puzzles/sudoku/logic/solver';
import { type LState, nakedPair, nextStep, pointing, TECHNIQUES, xWing } from '../src/puzzles/sudoku/logic/techniques';
import { sudokuModel, type SudokuState } from '../src/puzzles/sudoku/model';
import { TECHNIQUE_INFO } from '../src/puzzles/sudoku/techniqueInfo';
import type { SudokuPuzzle } from '../src/puzzles/sudoku/validator';
import practice from '../src/data/sudoku.practice.json';
import r1 from '../src/data/sudoku.r1.json';
import r2 from '../src/data/sudoku.r2.json';
import r3 from '../src/data/sudoku.r3.json';
import r4 from '../src/data/sudoku.r4.json';

type Rec = PuzzleRecord<SudokuPuzzle, string>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };

/** 빈 판(모든 후보 가능)에서 시작하는 인위적 상태 */
function blank(): LState {
  return { values: new Array(81).fill(0), cands: new Array(81).fill(ALL) };
}

describe('스도쿠 논리 솔버 — 기법별 예제', () => {
  it('포인팅: 1번 상자의 5가 1행에만 있으면 1행의 다른 상자에서 5를 지운다', () => {
    const s = blank();
    for (const c of [9, 10, 11, 18, 19, 20]) s.cands[c] &= ~bit(5); // 1번 상자 2·3행에서 5 제거
    const step = pointing(s)!;
    expect(step.tech).toBe('pointing');
    expect(step.digits).toEqual([5]);
    expect(step.elim!.map((e) => e.cell).sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it('네이키드 페어: 같은 행의 두 칸이 {1,2}면 다른 칸에서 1·2를 지운다', () => {
    const s = blank();
    s.cands[0] = bit(1) | bit(2);
    s.cands[1] = bit(1) | bit(2);
    const step = nakedPair(s)!;
    expect(step.tech).toBe('naked-pair');
    expect(step.pattern).toEqual([0, 1]);
    const elimCells = new Set(step.elim!.map((e) => e.cell));
    expect(elimCells.has(2)).toBe(true);
  });

  it('X-윙: 1·5행의 7이 2열·8열에만 있으면 두 열의 다른 칸에서 7을 지운다', () => {
    const s = blank();
    for (const r of [0, 4]) for (let c = 0; c < 9; c++) if (c !== 1 && c !== 7) s.cands[r * 9 + c] &= ~bit(7);
    const step = xWing(s)!;
    expect(step.tech).toBe('x-wing');
    const cells = step.elim!.map((e) => e.cell);
    expect(cells).toContain(2 * 9 + 1);
    expect(cells).toContain(8 * 9 + 7);
    expect(cells).not.toContain(0 * 9 + 1);
  });
});

describe('스도쿠 논리 솔버 — 건전성', () => {
  const check = (grid: string, solution: string) => {
    const sol = parseGrid(solution);
    const trace = logicSolve(parseGrid(grid));
    // 모든 단계가 정답과 모순되지 않아야 한다
    for (const step of trace.steps) {
      if (step.place) expect(sol[step.place.cell]).toBe(step.place.digit);
      for (const e of step.elim ?? []) expect(sol[e.cell]).not.toBe(e.digit);
    }
  };

  it('문제 풀의 모든 문제에서 어떤 단계도 정답을 지우거나 틀린 숫자를 놓지 않는다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) for (const rec of POOLS[r]) check(rec.puzzle.grid, rec.solution);
  });

  it('무작위로 만든 300문제에서도 건전하다', () => {
    const rng = createRng(99);
    for (let i = 0; i < 300; i++) {
      const p = makeSudoku(3, rng);
      check(p.grid, p.solution);
    }
  });
});

describe('기법 도감', () => {
  it('모든 기법에 설명과 연습 문제·예시 판이 있다', () => {
    const pr = practice as Record<string, { snapshot: { values: number[]; cands: number[] }; record: Rec }>;
    for (const t of TECHNIQUES) {
      expect(TECHNIQUE_INFO.find((x) => x.id === t.id), t.id).toBeTruthy();
      const e = pr[t.id];
      expect(e, t.id).toBeTruthy();
      // 예시 판에서 솔버가 찾는 다음 단계가 바로 그 기법이어야 한다
      const step = nextStep({ values: e.snapshot.values.slice(), cands: e.snapshot.cands.slice() });
      expect(step?.tech, t.id).toBe(t.id);
    }
  });
});

describe('스도쿠 힌트로 끝까지 풀기 (문제 풀 전체)', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 힌트 3단계의 적용만으로 정답에 도달하고, 힌트 기법 단계가 등급과 맞다`, () => {
     for (const rec of POOLS[r]) {
      let st: SudokuState = sudokuModel.init(rec);
      const seen = new Set<string>();
      for (let i = 0; i < 600; i++) {
        if (sudokuModel.check(rec, st).correct) break;
        const h = sudokuHints.next(rec, st)!;
        expect(h, '힌트가 끊기면 안 됨').toBeTruthy();
        expect(h.kind).toBe('deduction');
        if (h.level2.techniqueId) seen.add(h.level2.techniqueId);
        st = sudokuModel.apply(st, h.level3.apply!, rec);
      }
      expect(sudokuModel.check(rec, st).correct).toBe(true);
      const tierOf = (id: string) => TECHNIQUES.find((t) => t.id === id)!.tier;
      expect(Math.max(...[...seen].map(tierOf)), rec.id).toBe(r);
     }
    });
  }

  it('틀린 숫자가 있으면 그것부터 알려 준다', () => {
    const rec = POOLS[1][0];
    const sol = parseGrid(rec.solution);
    let st = sudokuModel.init(rec);
    const empty = st.values.findIndex((v) => v === 0);
    st = sudokuModel.apply(st, { t: 'set', cell: empty, d: (sol[empty] % 9) + 1 }, rec);
    const h = sudokuHints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level2.mark.cells).toEqual([empty]);
  });

  it('기본 메모 동작: 자동 채우기를 쓰면 기록에 남는다', () => {
    const rec = POOLS[1][0];
    const st = sudokuModel.apply(sudokuModel.init(rec), { t: 'autofill' }, rec);
    expect(st.autoCandidates).toBe(true);
    expect(st.notes.some((m) => m)).toBe(true);
  });
});
