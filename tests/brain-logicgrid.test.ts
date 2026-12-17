import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { ROUNDS, type PuzzleRecord } from '../src/core/types';
import { clueText, isOrderClue } from '../src/puzzles/brain/logicgrid/cats';
import { make } from '../src/puzzles/brain/logicgrid/generator';
import { allCluesNeeded, def } from '../src/puzzles/brain/logicgrid/kind';
import type { LogicGridPuzzle, LogicGridSolution, LogicGridState } from '../src/puzzles/brain/logicgrid/types';

type Rec = PuzzleRecord<LogicGridPuzzle, LogicGridSolution>;
const load = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `logicgrid.r${r}.json`), 'utf8'));

describe('논리 그리드 문제 풀', () => {
  for (const r of ROUNDS) {
    const pool = load(r);
    it(`라운드 ${r}: 8개 이상, 유일해·정답·등급·해설`, () => {
      expect(pool.length).toBeGreaterThanOrEqual(8);
      for (const rec of pool) {
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle);
        expect(g?.tier, rec.id).toBe(r);
        expect(g?.hardest).toBe(rec.grade.hardest);
        expect(rec.explanation && rec.explanation.length > 10).toBe(true);
      }
    });
    it(`라운드 ${r}: 판 크기·단서 기준`, () => {
      for (const rec of pool) {
        const n = rec.puzzle.cats[0].values.length, K = rec.puzzle.cats.length;
        expect([n, K]).toEqual([[5, 4], [5, 4], [6, 4], [6, 5]][r - 1]);
        if (r <= 2) expect(rec.puzzle.clues.some(isOrderClue)).toBe(false);
        if (r === 3) expect(rec.puzzle.clues.some(isOrderClue)).toBe(true);
        if (r === 4) expect(allCluesNeeded(rec.puzzle), rec.id).toBe(true);
      }
    });
  }

  it('단서 문장에 빈 값이나 어색한 조사가 없다', () => {
    for (const r of ROUNDS) for (const rec of load(r)) for (const c of rec.puzzle.clues) {
      const t = clueText(rec.puzzle, c);
      expect(t).not.toMatch(/undefined|NaN|을를|를을|은는|는은|\s\s/);
      expect(t.endsWith('요.')).toBe(true);
    }
  });
});

describe('논리 그리드 모델과 힌트', () => {
  const rec = load(2)[0];

  it('칸 넣기·단서 지우기 apply 는 순수하고, 같은 값은 그대로', () => {
    const s0 = def.model.init(rec) as LogicGridState;
    const s1 = def.model.apply(s0, { t: 'set', cell: 0, v: 2 }, rec) as LogicGridState;
    expect(s0.cells[0]).toBe(-1);
    expect(s1.cells[0]).toBe(2);
    expect(def.model.apply(s1, { t: 'set', cell: 0, v: 2 }, rec)).toBe(s1);
    const s2 = def.model.apply(s1, { t: 'strike', k: 1 }, rec) as LogicGridState;
    expect(s2.struck).toEqual([1]);
    expect((def.model.apply(s2, { t: 'strike', k: 1 }, rec) as LogicGridState).struck).toEqual([]);
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
    expect(def.autoCheck).toBe(true);
  });

  it('힌트만 따라가면 모든 문제를 끝까지 풀 수 있다', () => {
    for (const r of ROUNDS) for (const rc of load(r)) {
      let st = def.model.init(rc) as LogicGridState;
      for (let t = 0; t < 40 && !def.model.check(rc, st).correct; t++) {
        const h = def.hints.next(rc, st)!;
        expect(h, rc.id).toBeTruthy();
        expect(h.kind).toBe('deduction');
        expect(h.level3.text).not.toMatch(/undefined/);
        const next = def.model.apply(st, h.level3.apply, rc) as LogicGridState;
        expect(next).not.toBe(st);
        st = next;
      }
      expect(def.model.check(rc, st).correct, rc.id).toBe(true);
      expect(def.hints.next(rc, st)).toBeNull();
    }
  });

  it('틀린 칸이 있으면 그것부터 알려 주고 비운다', () => {
    const v = (rec.solution[0][0] + 1) % 5;
    const st = def.model.apply(def.model.init(rec), { t: 'set', cell: 0, v }, rec) as LogicGridState;
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level3.apply).toEqual({ t: 'set', cell: 0, v: -1 });
  });
});

describe('논리 그리드 생성기', () => {
  it('같은 시드 → 같은 문제 (결정적)', () => {
    let a = null, b = null;
    for (let s = 1; s < 50 && !a; s++) {
      a = make(1, createRng(s), []);
      b = make(1, createRng(s), []);
    }
    expect(a).toBeTruthy();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
