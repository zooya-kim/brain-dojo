import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { ROUNDS, type PuzzleRecord } from '../src/core/types';
import { make } from '../src/puzzles/pencil/kakuro/generator';
import { def, SIZE } from '../src/puzzles/pencil/kakuro/kind';
import {
  applyStep, bit, COMBOS, digitsOf, initialState, makeCtx, nextStep, place, type SState, TECH_BY_ID,
} from '../src/puzzles/pencil/kakuro/logic';
import type { KakuroPuzzle, KakuroSolution, KakuroState } from '../src/puzzles/pencil/kakuro/types';

type Rec = PuzzleRecord<KakuroPuzzle, KakuroSolution>;
const load = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `kakuro.r${r}.json`), 'utf8'));

/*  4×4 손 판 (단서 칸 포함)
 *   #    3\   13\   #
 *   \4   1    3    6\
 *   \7   2    4    1
 *   #    \11  6    5
 */
const P: KakuroPuzzle = {
  w: 4, h: 4,
  cells: [
    [0, 0], [3, 0], [13, 0], [0, 0],
    [0, 4], 0, 0, [6, 0],
    [0, 7], 0, 0, 0,
    [0, 0], [0, 11], 0, 0,
  ],
};
const SOL = '0000013002410065';
const tech = (id: string, ctx: ReturnType<typeof makeCtx>, st: SState) => TECH_BY_ID[id as keyof typeof TECH_BY_ID].fn(ctx, st);

describe('카쿠로 기법 (손으로 만든 판)', () => {
  const ctx = makeCtx(P);
  it('조합표: 2칸 3 = 1+2, 2칸 17 = 8+9, 3칸 6 = 1+2+3', () => {
    expect(COMBOS[2][3].map(digitsOf)).toEqual([[1, 2]]);
    expect(COMBOS[2][17].map(digitsOf)).toEqual([[8, 9]]);
    expect(COMBOS[3][6].map(digitsOf)).toEqual([[1, 2, 3]]);
    expect(COMBOS[2][10].length).toBe(4);
  });
  it('판과 정답이 맞다', () => {
    expect(def.validator.isSolution(P, SOL)).toBe(true);
    expect(ctx.runs.length).toBe(6);
  });
  it('조합 후보: 유일 조합 줄(세로 2칸 3)부터 1·2로 제한', () => {
    const s = tech('kakuro-combo', ctx, initialState(ctx))!;
    expect(s.combos?.length).toBe(1);
    const run = ctx.runs[s.run!];
    expect(run.sum).toBe(3);
    const st = applyStep(ctx, initialState(ctx), s);
    for (const c of run.cells) expect(digitsOf(st.cand[c])).toEqual([1, 2]);
  });
  it('줄의 마지막 칸', () => {
    const st = place(ctx, initialState(ctx), 5, 1);
    expect(tech('kakuro-last-cell', ctx, st)?.place).toEqual({ cell: 9, digit: 2 });
  });
  it('칸 교차(후보 하나)', () => {
    const st = initialState(ctx);
    const cand = st.cand.slice();
    cand[10] = bit(4);
    expect(tech('kakuro-naked-single', ctx, { values: st.values, cand })?.place).toEqual({ cell: 10, digit: 4 });
  });
  it('조합 교차: 남은 두 칸의 짝 맞추기 (가로 11 에서 한 칸이 5·6이면 다른 칸도 5·6)', () => {
    const st = initialState(ctx);
    const cand = st.cand.slice();
    cand[15] = bit(5) | bit(6);
    const s = tech('kakuro-combo-cross', ctx, { values: st.values, cand });
    expect(s).toBeTruthy();
    for (const e of s!.elim!) expect(SOL[e.cell] === String(e.digit)).toBe(false);
  });
  it('네이키드 페어 (줄 안)', () => {
    const st = initialState(ctx);
    const cand = st.cand.slice();
    cand[9] = bit(1) | bit(2); cand[10] = bit(1) | bit(2); cand[11] = bit(1) | bit(2) | bit(4);
    const s = tech('kakuro-naked-pair', ctx, { values: st.values, cand })!;
    expect(s.pattern).toEqual([9, 10]);
    expect(s.elim).toEqual([{ cell: 11, digit: 1 }, { cell: 11, digit: 2 }]);
  });
  it('영역 합 빼기: 2~3행 가로 합 − 안쪽 세로 합으로 영역 밖 칸 계산', () => {
    const st = place(ctx, initialState(ctx), 15, 5);
    const s = tech('kakuro-region-sum', ctx, st)!;
    expect(s.place).toEqual({ cell: 14, digit: 6 });
    expect(s.region?.mode).toBe('outie');
  });
});

describe('카쿠로 문제 풀', () => {
  for (const r of ROUNDS) {
    const pool = load(r);
    it(`라운드 ${r}: 8개 이상, 크기 ${SIZE[r].join('×')}, 유일해·정답·등급·해설`, () => {
      expect(pool.length).toBeGreaterThanOrEqual(8);
      for (const rec of pool) {
        expect([rec.puzzle.w, rec.puzzle.h]).toEqual(SIZE[r]);
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle)!;
        expect(g.tier, rec.id).toBe(r);
        expect(g.hardest).toBe(rec.grade.hardest);
        expect(TECH_BY_ID[g.hardest as keyof typeof TECH_BY_ID].level).toBe(r);
        expect(rec.explanation && rec.explanation.length > 10).toBe(true);
      }
    });
  }
  it('같은 문제가 두 번 들어 있지 않다', () => {
    const keys = ROUNDS.flatMap((r) => load(r).map((x) => JSON.stringify(x.puzzle)));
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('모든 기법 단계가 정답과 어긋나지 않는다', () => {
    for (const r of ROUNDS) for (const rec of load(r)) {
      const ctx = makeCtx(rec.puzzle);
      let st = initialState(ctx);
      for (let k = 0; k < 2000 && ctx.whites.some((c) => !st.values[c]); k++) {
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

describe('카쿠로 모델과 힌트', () => {
  const rec = load(2)[0];
  it('힌트 3단계만 따라가면 모든 문제가 풀린다', () => {
    for (const r of ROUNDS) for (const rc of load(r)) {
      let st = def.model.init(rc) as KakuroState;
      for (let t = 0; t < 2000 && !def.model.check(rc, st).correct; t++) {
        const h = def.hints.next(rc, st)!;
        expect(h, rc.id).toBeTruthy();
        expect(h.kind).toBe('deduction');
        for (const txt of [h.level1.text, h.level2.text, h.level3.text]) expect(txt).not.toMatch(/undefined|NaN|찾지 못했어요/);
        const next = def.model.apply(st, h.level3.apply, rc) as KakuroState;
        expect(next).not.toBe(st);
        st = next;
      }
      expect(def.model.check(rc, st).correct, rc.id).toBe(true);
      expect(def.hints.next(rc, st)).toBeNull();
    }
  }, 120000);
  it('틀린 숫자는 힌트가 먼저 알려 주고 지운다', () => {
    const ctx = makeCtx(rec.puzzle);
    const cell = ctx.whites[0];
    const wrong = (Number(rec.solution[cell]) % 9) + 1;
    const st = def.model.apply(def.model.init(rec), { t: 'set', cell, d: wrong }, rec) as KakuroState;
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level3.apply).toEqual({ t: 'set', cell, d: 0 });
  });
  it('apply 는 순수하고, 아무 변화 없는 수는 같은 객체를 돌려준다', () => {
    const ctx = makeCtx(rec.puzzle);
    const s0 = def.model.init(rec) as KakuroState;
    const snap = JSON.stringify(s0);
    const cell = ctx.whites[0];
    const s1 = def.model.apply(s0, { t: 'set', cell, d: 3 }, rec) as KakuroState;
    expect(JSON.stringify(s0)).toBe(snap);
    expect(s1.values[cell]).toBe(3);
    expect(def.model.apply(s1, { t: 'set', cell, d: 3 }, rec)).toBe(s1);
    expect(def.model.apply(s0, { t: 'set', cell: 0, d: 3 }, rec)).toBe(s0); // 검은 칸
    const s2 = def.model.apply(s0, { t: 'note', cell, d: 4 }, rec) as KakuroState;
    expect(s2.notes[cell]).toBe(bit(4));
    const s3 = def.model.apply(s2, { t: 'set', cell: ctx.peers[cell][0], d: 4 }, rec) as KakuroState;
    expect(s3.notes[cell]).toBe(0); // 같은 줄 메모에서 자동으로 지움
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
    expect(def.model.check(rec, s0).complete).toBe(false);
    expect(def.autoCheck).toBe(true);
  });
});

describe('카쿠로 생성기', () => {
  it('같은 시드 → 같은 문제 (결정적)', () => {
    let a = null, b = null;
    for (let s = 1; s < 400 && !a; s++) {
      a = make(1, createRng(s), []);
      b = make(1, createRng(s), []);
    }
    expect(a).toBeTruthy();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
