import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { def } from '../src/puzzles/pencil/starbattle/kind';
import { DOT, findSolutions, logicSolve, STAR, techStep, UNK } from '../src/puzzles/pencil/starbattle/logic';
import type { SbMove, SbPuzzle, SbSolution, SbState } from '../src/puzzles/pencil/starbattle/types';
import r1 from '../src/data/starbattle.r1.json';
import r2 from '../src/data/starbattle.r2.json';
import r3 from '../src/data/starbattle.r3.json';
import r4 from '../src/data/starbattle.r4.json';

type Rec = PuzzleRecord<SbPuzzle, SbSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };
const SIZE: Record<Round, [number, number]> = { 1: [6, 1], 2: [8, 1], 3: [10, 2], 4: [10, 2] };

/** 행마다 한 영역인 n×n 판 (기법 시험용) */
const rowsBoard = (n: number, k: number): SbPuzzle => ({ n, k, regions: Array.from({ length: n * n }, (_, i) => Math.floor(i / n)) });
const empty = (n: number) => new Array(n * n).fill(UNK);

describe('스타 배틀 기법 (작은 판)', () => {
  it('P1 별 주변 지우기: 별 둘레 8칸', () => {
    const p = rowsBoard(5, 1);
    const cells = empty(5);
    cells[12] = STAR;
    const s = techStep('sb-neighbor', p, cells)!;
    expect(s.level).toBe(1);
    expect(s.dots.sort((a, b) => a - b)).toEqual([6, 7, 8, 11, 13, 16, 17, 18]);
  });
  it('P1 다 찬 줄 / 남은 칸 = 남은 별', () => {
    const p = rowsBoard(5, 1);
    const cells = empty(5);
    cells[2] = STAR;
    expect(techStep('sb-full', p, cells)!.dots).toEqual([0, 1, 3, 4]);
    const c2 = empty(5);
    for (const i of [5, 6, 8, 9]) c2[i] = DOT;
    const s = techStep('sb-exact', p, c2)!;
    expect(s.stars).toEqual([7]);
  });
  it('P1 한 줄에 갇힌 영역: 그 행의 다른 칸은 빈다', () => {
    // 영역 0 = 0행의 0~2열, 나머지 영역은 아무렇게나
    const regions = [0, 0, 0, 1, 1, 2, 2, 1, 1, 1, 2, 3, 3, 3, 1, 2, 4, 4, 3, 3, 2, 4, 4, 4, 4];
    const s = techStep('sb-confine', { n: 5, k: 1, regions }, empty(5))!;
    expect(s.level).toBe(1);
    expect(s.dots).toEqual([3, 4]);
  });
  it('P2 N개 영역이 N줄 차지: 영역 두 개가 0~1행을 차지', () => {
    const regions = [
      0, 0, 1, 1, 2,
      0, 0, 1, 1, 2,
      3, 3, 2, 2, 2,
      3, 4, 4, 4, 2,
      3, 4, 4, 4, 4,
    ];
    const s = techStep('sb-claim', { n: 5, k: 1, regions }, empty(5))!;
    expect(s.level).toBe(2);
    expect(s.dots).toEqual([4, 9]);
  });
  it('P2 막는 칸: 별을 두면 두 칸짜리 영역을 모두 막는 칸', () => {
    const regions = [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4];
    const s = techStep('sb-block', { n: 5, k: 1, regions }, empty(5))!;
    expect(s.level).toBe(2);
    expect(s.dots).toEqual([5]);
  });
  it('P3 2×2 블록 세기: ★2 행의 남은 칸을 2×2 두 개로 덮으면 아래 칸이 빈다', () => {
    const p = rowsBoard(6, 2);
    const cells = empty(6);
    cells[2] = DOT;
    cells[5] = DOT;
    const s = techStep('sb-2x2', p, cells)!;
    expect(s.level).toBe(3);
    expect(s.dots.sort((a, b) => a - b)).toEqual([6, 7, 9, 10]);
  });
  it('P4 가정·모순: P3까지로 막힌 R4 판에서 정답과 맞는 한 칸을 정한다', () => {
    const rec = POOLS[4][0];
    const stuck = logicSolve(rec.puzzle, 3);
    expect(stuck.solved).toBe(false);
    const s = techStep('sb-assume', rec.puzzle, stuck.cells)!;
    expect(s.level).toBe(4);
    for (const c of s.stars) expect(rec.solution[c]).toBe('1');
    for (const c of s.dots) expect(rec.solution[c]).toBe('0');
  });
  it('해 세기: 4×4 ★1, 행 영역이면 해가 2개', () => {
    expect(findSolutions(rowsBoard(4, 1), 5)).toHaveLength(2);
    expect(def.validator.countSolutions(rowsBoard(4, 1), 2)).toBe(2);
  });
});

describe('스타 배틀 문제 풀', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 크기·유일해·등급 재확인`, () => {
      expect(POOLS[r].length).toBeGreaterThanOrEqual(8);
      for (const rec of POOLS[r]) {
        expect([rec.puzzle.n, rec.puzzle.k]).toEqual(SIZE[r]);
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle)!;
        expect(g.tier, rec.id).toBe(r);
        expect(g.hardest).toBe(rec.grade.hardest);
        expect(g.score).toBe(rec.grade.score);
        expect(rec.explanation).toBeTruthy();
      }
    });
  }
});

describe('스타 배틀 플레이', () => {
  it('힌트 3단계만 따라가면 모든 문제가 풀린다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      for (const rec of POOLS[r]) {
        let st: SbState = def.model.init(rec);
        let n = 0;
        while (!def.model.check(rec, st).correct) {
          const h = def.hints.next(rec, st);
          expect(h, rec.id).not.toBeNull();
          expect(h!.kind).toBe('deduction');
          const next = def.model.apply(st, h!.level3.apply, rec);
          expect(next).not.toBe(st);
          st = next;
          expect(++n).toBeLessThan(rec.puzzle.n * rec.puzzle.n * 2);
        }
        expect(def.hints.next(rec, st)).toBeNull();
      }
    }
  }, 120000);
  it('틀린 별·틀린 점을 먼저 짚어 준다', () => {
    const rec = POOLS[2][0];
    const wrong = rec.solution.indexOf('0');
    let st = def.model.apply(def.model.init(rec), { t: 'tap', i: wrong }, rec);
    let h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    st = def.model.apply(st, h.level3.apply, rec);
    expect(st.cells[wrong]).toBe(UNK);
    const starCell = rec.solution.indexOf('1');
    st = def.model.apply(st, { t: 'set', items: [{ i: starCell, v: DOT }] }, rec);
    h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level2.mark.cells).toEqual([starCell]);
  });
  it('모델: 순수 함수, 탭 순환, 정답 판정', () => {
    const rec = POOLS[1][0];
    const st0 = def.model.init(rec);
    const snap = JSON.stringify(st0);
    const a = def.model.apply(st0, { t: 'tap', i: 0 }, rec);
    const b = def.model.apply(a, { t: 'tap', i: 0 }, rec);
    const c = def.model.apply(b, { t: 'tap', i: 0 }, rec);
    expect([a.cells[0], b.cells[0], c.cells[0]]).toEqual([STAR, DOT, UNK]);
    expect(JSON.stringify(st0)).toBe(snap);
    expect(def.model.apply(st0, { t: 'tap', i: 999 } as SbMove, rec)).toBe(st0);
    expect(def.model.apply(st0, { t: 'set', items: [{ i: 0, v: UNK }] }, rec)).toBe(st0);
    expect(def.model.apply(st0, { t: 'bogus' } as unknown as SbMove, rec)).toBe(st0);
    const solved = def.model.solved(rec);
    expect(def.model.check(rec, solved)).toEqual({ complete: true, correct: true });
    // 점은 채점하지 않는다: 별만 정답이면 정답
    const starsOnly: SbState = { cells: solved.cells.map((v: number) => (v === STAR ? STAR : UNK)) };
    expect(def.model.check(rec, starsOnly).correct).toBe(true);
    expect(def.autoCheck).toBe(true);
  });
});
