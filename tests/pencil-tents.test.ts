import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { def } from '../src/puzzles/pencil/tents/kind';
import { emptyCells, findSolutions, geoOf, GRASS, logicSolve, techStep, TENT, UNK } from '../src/puzzles/pencil/tents/logic';
import type { TnMove, TnPuzzle, TnSolution, TnState } from '../src/puzzles/pencil/tents/types';
import r1 from '../src/data/tents.r1.json';
import r2 from '../src/data/tents.r2.json';
import r3 from '../src/data/tents.r3.json';
import r4 from '../src/data/tents.r4.json';

type Rec = PuzzleRecord<TnPuzzle, TnSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };
const SIZE: Record<Round, number> = { 1: 6, 2: 8, 3: 10, 4: 15 };

/** 기법 시험용 판 (숫자는 기본 1) */
const board = (n: number, trees: number[], rows?: number[], cols?: number[]): TnPuzzle =>
  ({ n, trees, rows: rows ?? new Array(n).fill(1), cols: cols ?? new Array(n).fill(1) });
const start = (p: TnPuzzle) => emptyCells(geoOf(p));

describe('텐트 기법 (작은 판)', () => {
  it('P1 나무와 먼 칸', () => {
    const p = board(4, [0]);
    const s = techStep('tn-far', p, start(p))!;
    expect(s.level).toBe(1);
    expect(s.grass).toEqual([2, 3]);
  });
  it('P1 텐트 둘레 / 0 줄 / 남은 칸 = 남은 텐트 / 나무 옆 한 칸', () => {
    const p = board(5, [6], [0, 1, 1, 1, 1]);
    const c = start(p);
    c[11] = TENT;
    expect(techStep('tn-neighbor', p, c)!.grass.sort((a, b) => a - b)).toEqual([5, 7, 10, 12, 15, 16, 17]);
    expect(techStep('tn-full', p, start(p))!.grass).toEqual([0, 1, 2, 3, 4]);
    const c3 = start(p);
    for (const i of [1, 5, 7]) c3[i] = GRASS;
    const lone = techStep('tn-lonely', p, c3)!;
    expect(lone.tents).toEqual([11]);
  });
  it('P1 남은 칸 = 남은 텐트', () => {
    const p = board(4, [5], [0, 1, 0, 0], [1, 0, 0, 0]);
    const c = start(p);
    for (const i of [6, 7]) c[i] = GRASS;
    expect(techStep('tn-exact', p, c)!.tents).toEqual([4]);
  });
  it('P2 줄 칸 나누기: 5칸 줄에 텐트 3개면 한 칸 걸러', () => {
    const p = board(5, [5, 7, 9], [3, 0, 0, 0, 0], [1, 0, 1, 0, 1]);
    const s = techStep('tn-slots', p, start(p))!;
    expect(s.level).toBe(2);
    expect(s.tents).toEqual([0, 2, 4]);
    expect(s.grass).toEqual([1, 3]);
  });
  it('P2 줄 칸 나누기: 4칸 줄에 텐트 2개면 옆 줄의 가운데 칸이 풀밭', () => {
    const p = board(4, [], [0, 2, 0, 0], [1, 0, 1, 0]);
    const s = techStep('tn-slots', p, start(p))!;
    expect(s.tents).toEqual([]);
    expect(s.grass).toEqual([0, 1, 2, 3, 8, 9, 10, 11]);
  });
  it('P2 막는 칸: 텐트를 두면 모서리 나무의 자리가 모두 막히는 칸', () => {
    const p = board(4, [0]);
    const s = techStep('tn-block', p, start(p))!;
    expect(s.level).toBe(2);
    expect(s.grass).toEqual([5]);
  });
  it('P3 짝 정해진 나무: 텐트와 짝이 된 나무 옆의 다른 칸', () => {
    const p = board(5, [6]);
    const c = start(p);
    c[1] = TENT;
    const s = techStep('tn-pair', p, c)!;
    expect(s.level).toBe(3);
    expect(s.grass).toEqual([5, 7, 11]);
  });
  it('P3 1:1 짝짓기: 나무 하나에 텐트 둘은 불가능', () => {
    const p = board(5, [12]);
    const c = start(p);
    c[7] = TENT;
    const s = techStep('tn-match', p, c)!;
    expect(s.level).toBe(3);
    expect(s.grass).toEqual([11]);
  });
  it('P4 가정·모순: P3까지로 막힌 R4 판에서 정답과 맞는 한 칸을 정한다', () => {
    const rec = POOLS[4][0];
    const stuck = logicSolve(rec.puzzle, 3);
    expect(stuck.solved).toBe(false);
    const s = techStep('tn-assume', rec.puzzle, stuck.cells)!;
    expect(s.level).toBe(4);
    for (const c of s.tents) expect(rec.solution[c]).toBe('1');
    for (const c of s.grass) expect(rec.solution[c]).toBe('0');
  });
  it('해 세기: 작은 판', () => {
    expect(findSolutions(board(4, [5], [0, 1, 0, 0], [1, 0, 0, 0]), 5)).toEqual(['0000100000000000']);
    expect(findSolutions(board(4, [5], [0, 0, 0, 1], [0, 0, 0, 1]), 5)).toHaveLength(0);
    expect(def.validator.countSolutions(board(4, [5], [1, 0, 0, 0], [0, 0, 0, 1]), 2)).toBe(0);
  });
});

describe('텐트 문제 풀', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 크기·유일해·등급 재확인`, () => {
      expect(POOLS[r].length).toBeGreaterThanOrEqual(8);
      for (const rec of POOLS[r]) {
        expect(rec.puzzle.n).toBe(SIZE[r]);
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

describe('텐트 플레이', () => {
  it('힌트 3단계만 따라가면 모든 문제가 풀린다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      for (const rec of POOLS[r]) {
        let st: TnState = def.model.init(rec);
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
  it('틀린 텐트·틀린 풀밭을 먼저 짚어 준다', () => {
    const rec = POOLS[2][0];
    const trees = new Set(rec.puzzle.trees);
    const wrong = [...rec.solution].findIndex((ch, i) => ch === '0' && !trees.has(i));
    let st = def.model.apply(def.model.init(rec), { t: 'tap', i: wrong }, rec);
    let h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    st = def.model.apply(st, h.level3.apply, rec);
    expect(st.cells[wrong]).toBe(UNK);
    const tent = rec.solution.indexOf('1');
    st = def.model.apply(st, { t: 'set', items: [{ i: tent, v: GRASS }] }, rec);
    h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level2.mark.cells).toEqual([tent]);
  });
  it('모델: 순수 함수, 탭 순환, 나무 칸은 바뀌지 않음, 정답 판정', () => {
    const rec = POOLS[1][0];
    const st0 = def.model.init(rec);
    const snap = JSON.stringify(st0);
    const free = [...Array(rec.puzzle.n ** 2).keys()].find((i) => !rec.puzzle.trees.includes(i))!;
    const a = def.model.apply(st0, { t: 'tap', i: free }, rec);
    const b = def.model.apply(a, { t: 'tap', i: free }, rec);
    const c = def.model.apply(b, { t: 'tap', i: free }, rec);
    expect([a.cells[free], b.cells[free], c.cells[free]]).toEqual([TENT, GRASS, UNK]);
    expect(JSON.stringify(st0)).toBe(snap);
    expect(def.model.apply(st0, { t: 'tap', i: rec.puzzle.trees[0] }, rec)).toBe(st0);
    expect(def.model.apply(st0, { t: 'set', items: [{ i: rec.puzzle.trees[0], v: TENT }] }, rec)).toBe(st0);
    expect(def.model.apply(st0, { t: 'tap', i: -1 } as TnMove, rec)).toBe(st0);
    const solved = def.model.solved(rec);
    expect(def.model.check(rec, solved)).toEqual({ complete: true, correct: true });
    const tentsOnly: TnState = { cells: solved.cells.map((v: number) => (v === TENT ? TENT : UNK)) };
    expect(def.model.check(rec, tentsOnly).correct).toBe(true);
    expect(def.autoCheck).toBe(true);
  });
});
