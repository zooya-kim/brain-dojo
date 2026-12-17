import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { ROUNDS, type PuzzleRecord } from '../src/core/types';
import { make } from '../src/puzzles/pencil/kenken/generator';
import { def, SIZE } from '../src/puzzles/pencil/kenken/kind';
import {
  applyStep, bit, initialState, makeCtx, nextStep, place, type SState, TECH_BY_ID,
} from '../src/puzzles/pencil/kenken/logic';
import type { KenkenPuzzle, KenkenSolution, KenkenState } from '../src/puzzles/pencil/kenken/types';

type Rec = PuzzleRecord<KenkenPuzzle, KenkenSolution>;
const load = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `kenken.r${r}.json`), 'utf8'));

// 1 2 3 4 / 3 4 1 2 / 2 1 4 3 / 4 3 2 1
const SOL = '1234341221434321';
const P: KenkenPuzzle = {
  n: 4,
  cages: [
    { cells: [0, 1], op: '+', target: 3 },
    { cells: [2, 3], op: '*', target: 12 },
    { cells: [4, 8], op: '-', target: 1 },
    { cells: [5, 6], op: '+', target: 5 },
    { cells: [7, 11], op: '+', target: 5 },
    { cells: [9, 13], op: '+', target: 4 },
    { cells: [10, 14], op: '*', target: 8 },
    { cells: [12], op: '=', target: 4 },
    { cells: [15], op: '=', target: 1 },
  ],
};
const run = (id: string, ctx: ReturnType<typeof makeCtx>, st: SState) => TECH_BY_ID[id as keyof typeof TECH_BY_ID].fn(ctx, st);

describe('켄켄 기법 (손으로 만든 4×4 판)', () => {
  const ctx = makeCtx(P);
  it('판과 정답이 맞다', () => {
    expect(def.validator.isSolution(P, SOL)).toBe(true);
  });
  it('케이지 조합: 2칸 3+ 는 1·2뿐', () => {
    const s = run('kenken-cage-combo', ctx, initialState(ctx))!;
    expect(s.cage).toBe(0);
    expect(s.elim).toContainEqual({ cell: 0, digit: 3 });
    expect(s.elim!.every((e) => e.digit > 2)).toBe(true);
  });
  it('마지막 칸', () => {
    let st = initialState(ctx);
    st = place(ctx, st, 0, 1); st = place(ctx, st, 1, 2); st = place(ctx, st, 2, 3);
    expect(run('kenken-full-house', ctx, st)?.place).toEqual({ cell: 3, digit: 4 });
  });
  it('케이지 마지막 칸: 5+ 에 4가 있으면 남은 칸은 1', () => {
    const st = place(ctx, initialState(ctx), 5, 4);
    expect(run('kenken-cage-last', ctx, st)?.place).toEqual({ cell: 6, digit: 1 });
  });
  it('후보 하나·숨은 싱글', () => {
    const st = initialState(ctx);
    const cand = st.cand.slice();
    cand[0] = bit(1);
    expect(run('kenken-naked-single', ctx, { values: st.values, cand })?.place).toEqual({ cell: 0, digit: 1 });
    const cand2 = st.cand.slice();
    for (const c of [0, 1, 3]) cand2[c] &= ~bit(3);
    expect(run('kenken-hidden-single', ctx, { values: st.values, cand: cand2 })?.place).toEqual({ cell: 2, digit: 3 });
  });
  it('케이지 조합 교차: 2행에 2가 있으면 5+ 는 1·4만', () => {
    let st = place(ctx, initialState(ctx), 7, 2);
    // P1 케이지 조합을 먼저 다 적용
    for (let s = run('kenken-cage-combo', ctx, st); s; s = run('kenken-cage-combo', ctx, st)) st = applyStep(ctx, st, s);
    let found = false;
    for (let s = run('kenken-cage-cross', ctx, st); s; s = run('kenken-cage-cross', ctx, st)) {
      if (s.cage === 3) { expect(s.elim).toContainEqual({ cell: 5, digit: 3 }); found = true; break; }
      st = applyStep(ctx, st, s);
    }
    expect(found).toBe(true);
  });
  it('네이키드 페어', () => {
    const st = initialState(ctx);
    const cand = st.cand.slice();
    cand[0] = bit(1) | bit(2); cand[1] = bit(1) | bit(2); cand[2] = bit(1) | bit(2) | bit(3); cand[3] = bit(3) | bit(4);
    const s = run('kenken-naked-pair', ctx, { values: st.values, cand })!;
    expect(s.pattern).toEqual([0, 1]);
    expect(s.elim).toEqual([{ cell: 2, digit: 1 }, { cell: 2, digit: 2 }]);
  });
  it('행 합 규칙: 1행 합 10 − 6+ 케이지 = 남은 칸 4', () => {
    const q: KenkenPuzzle = {
      n: 4,
      cages: [
        { cells: [0, 1, 2], op: '+', target: 6 }, { cells: [3, 7], op: '*', target: 8 },
        { cells: [4, 5], op: '+', target: 3 }, { cells: [6, 10], op: '+', target: 3 }, { cells: [8, 12], op: '+', target: 3 },
        { cells: [9, 13], op: '+', target: 3 }, { cells: [11, 15], op: '+', target: 3 }, { cells: [14], op: '=', target: 1 },
      ],
    };
    const c2 = makeCtx(q);
    const st: SState = { values: new Array(16).fill(0), cand: new Array(16).fill(c2.full) };
    const s = run('kenken-line-sum', c2, st)!;
    expect(s.place).toEqual({ cell: 3, digit: 4 });
    expect(s.sum?.mode).toBe('innie');
  });
});

describe('켄켄 문제 풀', () => {
  for (const r of ROUNDS) {
    const pool = load(r);
    it(`라운드 ${r}: 8개 이상, 크기 ${SIZE[r]}, 유일해·정답·등급·해설`, () => {
      expect(pool.length).toBeGreaterThanOrEqual(8);
      for (const rec of pool) {
        expect(rec.puzzle.n).toBe(SIZE[r]);
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle)!;
        expect(g.tier, rec.id).toBe(r);
        expect(g.hardest).toBe(rec.grade.hardest);
        expect(TECH_BY_ID[g.hardest as keyof typeof TECH_BY_ID].level).toBe(r);
        expect(rec.explanation && rec.explanation.length > 10).toBe(true);
        for (const cg of rec.puzzle.cages) if (cg.op === '-' || cg.op === '/') expect(cg.cells.length).toBe(2);
      }
    });
  }
  it('모든 기법 단계가 정답과 어긋나지 않는다', () => {
    for (const r of ROUNDS) for (const rec of load(r)) {
      const ctx = makeCtx(rec.puzzle);
      let st = initialState(ctx);
      for (let k = 0; k < 400 && st.values.some((v) => !v); k++) {
        const s = nextStep(ctx, st)!;
        expect(s, rec.id).toBeTruthy();
        if (s.place) expect(s.place.digit).toBe(Number(rec.solution[s.place.cell]));
        for (const e of s.elim ?? []) expect(e.digit).not.toBe(Number(rec.solution[e.cell]));
        st = applyStep(ctx, st, s);
      }
      expect(st.values.join('')).toBe(rec.solution);
    }
  });
});

describe('켄켄 모델과 힌트', () => {
  const rec = load(2)[0];
  it('힌트 3단계만 따라가면 모든 문제가 풀린다', () => {
    for (const r of ROUNDS) for (const rc of load(r)) {
      let st = def.model.init(rc) as KenkenState;
      for (let t = 0; t < 600 && !def.model.check(rc, st).correct; t++) {
        const h = def.hints.next(rc, st)!;
        expect(h, rc.id).toBeTruthy();
        expect(h.kind).toBe('deduction');
        for (const txt of [h.level1.text, h.level2.text, h.level3.text]) expect(txt).not.toMatch(/undefined|NaN|찾지 못했어요/);
        const next = def.model.apply(st, h.level3.apply, rc) as KenkenState;
        expect(next).not.toBe(st);
        st = next;
      }
      expect(def.model.check(rc, st).correct, rc.id).toBe(true);
      expect(def.hints.next(rc, st)).toBeNull();
    }
  });
  it('틀린 숫자는 힌트가 먼저 알려 주고 지운다', () => {
    const s0 = def.model.init(rec) as KenkenState;
    const cell = s0.values.findIndex((v) => !v);
    const wrong = (Number(rec.solution[cell]) % rec.puzzle.n) + 1;
    const st = def.model.apply(s0, { t: 'set', cell, d: wrong }, rec) as KenkenState;
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level3.apply).toEqual({ t: 'set', cell, d: 0 });
  });
  it('정답 후보가 빠진 메모도 실수로 알려 준다', () => {
    const s0 = def.model.init(rec) as KenkenState;
    const cell = s0.values.findIndex((v) => !v);
    const st = def.model.apply(s0, { t: 'setNotes', cell, mask: bit((Number(rec.solution[cell]) % rec.puzzle.n) + 1) }, rec) as KenkenState;
    expect(def.hints.next(rec, st)!.kind).toBe('mistake');
  });
  it('apply 는 순수하고, 아무 변화 없는 수는 같은 객체를 돌려준다', () => {
    const s0 = def.model.init(rec) as KenkenState;
    const snap = JSON.stringify(s0);
    const given = rec.puzzle.cages.find((c) => c.op === '=');
    const cell = s0.values.findIndex((v) => !v);
    const s1 = def.model.apply(s0, { t: 'set', cell, d: 1 }, rec) as KenkenState;
    expect(JSON.stringify(s0)).toBe(snap);
    expect(s1.values[cell]).toBe(1);
    expect(def.model.apply(s1, { t: 'set', cell, d: 1 }, rec)).toBe(s1);
    if (given) expect(def.model.apply(s0, { t: 'set', cell: given.cells[0], d: 2 }, rec)).toBe(s0);
    expect(def.model.apply(s0, { t: 'set', cell: 999, d: 1 }, rec)).toBe(s0);
    const s2 = def.model.apply(s0, { t: 'note', cell, d: 2 }, rec) as KenkenState;
    expect(s2.notes[cell]).toBe(bit(2));
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
    expect(def.model.check(rec, s0).complete).toBe(false);
    expect(def.autoCheck).toBe(true);
    expect(def.nameKo).toBe('켄켄');
  });
});

describe('켄켄 생성기', () => {
  it('같은 시드 → 같은 문제 (결정적)', () => {
    let a = null, b = null;
    for (let s = 1; s < 300 && !a; s++) {
      a = make(1, createRng(s), []);
      b = make(1, createRng(s), []);
    }
    expect(a).toBeTruthy();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
