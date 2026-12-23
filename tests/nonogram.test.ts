import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { nonogramHints } from '../src/puzzles/nonogram/hints';
import { isSingle, solveLine, valueOf } from '../src/puzzles/nonogram/logic';
import { lineDone, type NonogramMove, nonogramModel, type NonogramState } from '../src/puzzles/nonogram/model';
import { type Clue, type NonogramPuzzle, parseSolution } from '../src/puzzles/nonogram/types';
import r1 from '../src/data/nonogram.r1.json';
import r2 from '../src/data/nonogram.r2.json';
import r3 from '../src/data/nonogram.r3.json';
import r4 from '../src/data/nonogram.r4.json';

type Rec = PuzzleRecord<NonogramPuzzle, string>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };

const U = 0b11; // 흑백: 빈칸|칠함
const show = (m: Uint8Array | null) => (m ? Array.from(m, (x) => (isSingle(x) ? (valueOf(x) ? '#' : 'x') : '?')).join('') : 'null');

describe('노노그램 줄 풀이', () => {
  it('겹치기: 10칸에 8 블록 → 가운데 6칸 확정', () => {
    expect(show(solveLine([[8, 1]], new Array(10).fill(U)))).toBe('??######??');
  });
  it('빈 단서 → 전부 빈칸', () => {
    expect(show(solveLine([], new Array(5).fill(U)))).toBe('xxxxx');
  });
  it('이미 칠한 칸과 단서 맞추기: [1,1] 에서 첫 칸이 칠해져 있으면 둘째 칸은 빈칸', () => {
    const cells = new Array(5).fill(U);
    cells[0] = 0b10;
    expect(show(solveLine([[1, 1], [1, 1]], cells))).toBe('#x???');
  });
  it('모순이면 null', () => {
    const cells = new Array(3).fill(U);
    cells[1] = 0b01;
    expect(solveLine([[3, 1]], cells)).toBeNull();
  });
  it('컬러: 다른 색 블록은 붙을 수 있다', () => {
    const clue: Clue[] = [[2, 1], [2, 2]];
    expect(show(solveLine(clue, new Array(4).fill(0b111)))).toBe('####');
  });
});

describe('노노그램 힌트로 끝까지 풀기 (문제 풀 전체)', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 힌트만으로 완성되고, 라운드 3·4는 가정·모순 힌트가 나온다`, () => {
     for (const rec of POOLS[r]) {
      let st: NonogramState = nonogramModel.init(rec);
      const kinds = new Set<string>();
      for (let i = 0; i < 4000; i++) {
        if (nonogramModel.check(rec, st).correct) break;
        const h = nonogramHints.next(rec, st)!;
        expect(h, '힌트가 끊기면 안 됨').toBeTruthy();
        expect(h.kind).toBe('deduction');
        kinds.add(h.level2.techniqueId ?? '');
        if (h.level3.apply) st = nonogramModel.apply(st, h.level3.apply, rec);
        else throw new Error('적용할 수 없는 힌트');
      }
      expect(nonogramModel.check(rec, st).correct).toBe(true);
      if (r <= 2) expect(kinds.has('contradiction')).toBe(false);
      else expect(kinds.has('contradiction')).toBe(true);
     }
    });
  }

  it('잘못 칠한 칸이 있으면 그것부터 알려 준다', () => {
    const rec = POOLS[1][0];
    const sol = parseSolution(rec.solution);
    const empty = sol.findIndex((v) => v === 0);
    const st = nonogramModel.apply(nonogramModel.init(rec), { t: 'paint', cells: [empty], v: 1 }, rec);
    const h = nonogramHints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level2.mark.cells).toEqual([empty]);
  });

  it('가정해 보기: 돌아가면 시작할 때의 판, 남기면 지금 판', () => {
    const rec = POOLS[1][0];
    const run = (...ms: NonogramMove[]) => ms.reduce((s, m) => nonogramModel.apply(s, m, rec), nonogramModel.init(rec));
    const before: NonogramMove = { t: 'paint', cells: [0, 1], v: 1 };
    const start: NonogramMove = { t: 'trial', do: 'start' };
    const a: NonogramMove[] = [before, start, { t: 'paint', cells: [1, 2], v: -1 }, { t: 'set', items: [[5, 1]] }];
    const mid = run(...a);
    expect(mid.cells.slice(0, 6)).toEqual([1, -1, -1, 0, 0, 1]);
    expect(nonogramModel.apply(mid, start, rec)).toBe(mid);
    const back = run(...a, { t: 'trial', do: 'revert' });
    expect(back).toEqual(run(before));
    const kept = run(...a, { t: 'trial', do: 'keep' });
    expect(kept).toEqual({ cells: mid.cells });
    expect(nonogramModel.apply(kept, { t: 'trial', do: 'revert' }, rec)).toBe(kept);
  });

  it('완성된 줄은 단서를 흐리게 표시할 수 있다', () => {
    const rec = POOLS[1][0];
    const solved = nonogramModel.solved(rec);
    for (let l = 0; l < rec.puzzle.width + rec.puzzle.height; l++) expect(lineDone(rec.puzzle, solved.cells, l)).toBe(true);
  });
});
