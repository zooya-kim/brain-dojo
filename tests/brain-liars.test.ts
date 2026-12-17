import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { ROUNDS, type PuzzleRecord } from '../src/core/types';
import { make } from '../src/puzzles/brain/liars/generator';
import { def } from '../src/puzzles/brain/liars/kind';
import { consistentAssignments, stmtText } from '../src/puzzles/brain/liars/logic';
import type { LiarsPuzzle, LiarsSolution, LiarsState } from '../src/puzzles/brain/liars/types';

type Rec = PuzzleRecord<LiarsPuzzle, LiarsSolution>;
const load = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `liars.r${r}.json`), 'utf8'));

describe('참말·거짓말 문제 풀', () => {
  for (const r of ROUNDS) {
    const pool = load(r);
    it(`라운드 ${r}: 8개 이상, 유일해·정답·등급·해설`, () => {
      expect(pool.length).toBeGreaterThanOrEqual(8);
      for (const rec of pool) {
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(consistentAssignments(rec.puzzle).length).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle);
        expect(g?.tier, rec.id).toBe(r);
        expect(g?.hardest).toBe(rec.grade.hardest);
        expect(rec.explanation && rec.explanation.length > 10).toBe(true);
      }
    });
    it(`라운드 ${r}: 인원·거짓말쟁이 수 공개 기준`, () => {
      for (const rec of pool) {
        expect(rec.puzzle.names.length).toBe([5, 6, 7, 7][r - 1]);
        expect(rec.puzzle.liars === null).toBe(r >= 3);
      }
    });
  }

  it('문장에 빈 값이나 잘못된 조사가 없다', () => {
    for (const r of ROUNDS) for (const rec of load(r)) {
      rec.puzzle.names.forEach((_, i) => {
        const t = stmtText(rec.puzzle, i);
        expect(t).not.toMatch(/undefined|NaN|나가 |나은 /);
        expect(t.endsWith('요.')).toBe(true);
      });
    }
  });
});

describe('참말·거짓말 모델과 힌트', () => {
  const rec = load(3)[0];
  const n = rec.puzzle.names.length;

  it('표시·되돌리기용 apply 는 순수하고, 같은 표시는 그대로', () => {
    const s0 = def.model.init(rec) as LiarsState;
    const s1 = def.model.apply(s0, { t: 'mark', i: 0, v: 1 }, rec);
    expect(s1).not.toBe(s0);
    expect(s0.marks[0]).toBe(0);
    expect(def.model.apply(s1, { t: 'mark', i: 0, v: 1 }, rec)).toBe(s1);
    expect(def.model.check(rec, s1).complete).toBe(false);
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
    expect(def.autoCheck).toBe(false);
  });

  it('힌트만 따라가면 모든 문제를 끝까지 풀 수 있다', () => {
    for (const r of ROUNDS) for (const rc of load(r)) {
      let st = def.model.init(rc) as LiarsState;
      for (let t = 0; t < 20 && !def.model.check(rc, st).correct; t++) {
        const h = def.hints.next(rc, st)!;
        expect(h, rc.id).toBeTruthy();
        expect(h.kind).toBe('deduction');
        expect(h.level3.text).not.toMatch(/undefined/);
        st = def.model.apply(st, h.level3.apply, rc) as LiarsState;
      }
      expect(def.model.check(rc, st).correct, rc.id).toBe(true);
      expect(def.hints.next(rc, st)).toBeNull();
    }
  });

  it('틀린 표시가 있으면 그것부터 알려 주고 고친다', () => {
    const wrong = rec.solution[2] ? 2 : 1;
    const st = def.model.apply(def.model.init(rec), { t: 'mark', i: 2, v: wrong }, rec) as LiarsState;
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level2.mark.cells).toEqual([2]);
    const fixed = def.model.apply(st, h.level3.apply, rec) as LiarsState;
    expect(fixed.marks[2]).toBe(rec.solution[2] ? 1 : 2);
    expect(n).toBe(7);
  });
});

describe('참말·거짓말 생성기', () => {
  it('같은 시드 → 같은 문제 (결정적)', () => {
    const a = make(2, createRng(42), []);
    const b = make(2, createRng(42), []);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
