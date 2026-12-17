import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord, Round } from '../src/core/types';
import { latinSquare, shadePattern } from '../src/puzzles/pencil/hitori/generator';
import { def } from '../src/puzzles/pencil/hitori/kind';
import { countHitori, ctxOf, isHitoriSolution, logicSolve, TECHS, type Known, type TechId } from '../src/puzzles/pencil/hitori/logic';
import type { HitoriMove, HitoriPuzzle, HitoriSolution, HitoriState } from '../src/puzzles/pencil/hitori/types';
import r1 from '../src/data/hitori.r1.json';
import r2 from '../src/data/hitori.r2.json';
import r3 from '../src/data/hitori.r3.json';
import r4 from '../src/data/hitori.r4.json';

type Rec = PuzzleRecord<HitoriPuzzle, HitoriSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };

/** grid: 숫자 행들, marks: # = 칠함, o = 흰 칸, . = 모름 (겹치지 않는 칸도 모름으로 둔다) */
function run(tech: TechId, grid: number[][], marks?: string[]) {
  const n = grid.length;
  const p: HitoriPuzzle = { n, grid: grid.flat() };
  const k: Known = new Int8Array(n * n).fill(-1);
  (marks ?? []).join('').split('').forEach((ch, i) => { if (ch === '#') k[i] = 1; else if (ch === 'o') k[i] = 0; });
  return TECHS[tech](ctxOf(p), k);
}
const G4 = [[1, 2, 3, 4], [2, 3, 4, 1], [3, 4, 1, 2], [4, 1, 2, 3]];

describe('히토리 기법', () => {
  it('칠한 칸 옆은 흰 칸', () => {
    const s = run('ht-neighbor', G4, ['....', '.#..', '....', '....']);
    expect(s).toMatchObject({ v: 0, cells: [1, 4, 6, 9] });
  });
  it('흰 칸과 같은 숫자 칠하기', () => {
    const s = run('ht-dup', [[1, 2, 1, 4], [2, 3, 4, 1], [3, 4, 1, 2], [4, 1, 2, 3]], ['o...']);
    expect(s).toMatchObject({ v: 1, cells: [2] });
  });
  it('세 개 연속: 양 끝은 칠한 칸', () => {
    const s = run('ht-triple', [[2, 2, 2, 4], [2, 3, 4, 1], [3, 4, 1, 2], [4, 1, 2, 3]]);
    expect(s).toMatchObject({ v: 1, cells: [0, 2] });
  });
  it('샌드위치: 가운데는 흰 칸', () => {
    const s = run('ht-sandwich', [[1, 2, 1, 4], [2, 3, 4, 1], [3, 4, 1, 2], [4, 1, 2, 3]]);
    expect(s).toMatchObject({ v: 0, cells: [1] });
  });
  it('짝 제거: 붙은 쌍이 있으면 같은 줄의 다른 같은 숫자는 칠한 칸', () => {
    const s = run('ht-pair', [[1, 1, 2, 1], [2, 3, 4, 2], [3, 4, 1, 3], [4, 2, 3, 4]]);
    expect(s).toMatchObject({ v: 1, cells: [3] });
  });
  it('고립 방지', () => {
    const s = run('ht-isolate', G4, ['....', '#...', '....', '....']);
    expect(s).toMatchObject({ v: 0, cells: [1] });
  });
  it('흰 칸 연결성: 대각선 줄을 완성하는 칸은 흰 칸', () => {
    // 1행 3열·2행 2열이 칠해져 있어 3행 1열을 칠하면 왼쪽 위 모서리가 갇힌다
    const s = run('ht-cut', G4, ['o.#o', 'o#.o', '....', '...o']);
    expect(s?.v).toBe(0);
    expect(s?.cells).toEqual([8]);
  });
  it('가정·모순: P3까지 막힌 R4 문제에서 정답과 맞는 한 수를 찾는다', () => {
    const rec = POOLS[4].find((r) => r.grade.hardest === 'ht-assume')!;
    expect(rec).toBeTruthy();
    const stuck = logicSolve(rec.puzzle, undefined, 3);
    expect(stuck.solved).toBe(false);
    const s = TECHS['ht-assume'](ctxOf(rec.puzzle), stuck.k)!;
    expect(s).toBeTruthy();
    for (const x of s.cells) expect(rec.solution[x]).toBe(s.v);
  });
});

describe('히토리 전수 탐색', () => {
  it('4×4 판에서 모든 칠하기를 다 세어 본 결과와 같다', () => {
    const rng = createRng(5);
    let uniq = 0;
    for (let t = 0; t < 40; t++) {
      const n = 4;
      const grid = latinSquare(n, rng);
      const sh = shadePattern(n, rng, 0.3);
      for (let i = 0; i < n * n; i++) if (sh[i]) {
        const r = Math.floor(i / n), c = i % n;
        const src = [];
        for (let k = 0; k < n; k++) { if (!sh[r * n + k]) src.push(r * n + k); if (!sh[k * n + c]) src.push(k * n + c); }
        grid[i] = grid[rng.pick(src)];
      }
      const p = { n, grid };
      let brute = 0;
      for (let m = 0; m < 1 << 16; m++) if (isHitoriSolution(p, Array.from({ length: 16 }, (_, i) => (m >> i) & 1))) brute++;
      expect(countHitori(p, 1000)).toBe(brute);
      if (brute === 1) {
        uniq++;
        const r = logicSolve(p);
        if (r.solved) expect(Array.from(r.k)).toEqual(sh);
      }
    }
    expect(uniq).toBeGreaterThan(3);
  });
});

describe('히토리 문제 풀', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 유일해·정답·등급 재검사`, () => {
      expect(POOLS[r].length).toBeGreaterThanOrEqual(8);
      const size = { 1: 5, 2: 7, 3: 9, 4: 12 }[r];
      for (const rec of POOLS[r]) {
        expect(rec.puzzle.n).toBe(size);
        expect(def.validator.countSolutions(rec.puzzle, 2)).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution)).toBe(true);
        const g = def.grader.grade(rec.puzzle)!;
        expect(g.tier).toBe(r);
        expect(g.hardest).toBe(rec.grade.hardest);
      }
    });
  }
});

describe('히토리 플레이', () => {
  it('힌트 3단계만 적용해도 모든 문제가 풀린다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      for (const rec of POOLS[r]) {
        let st: HitoriState = def.model.init(rec);
        for (let n = 0; n < 400 && !def.model.check(rec, st).correct; n++) {
          const h = def.hints.next(rec, st)!;
          expect(h.kind).toBe('deduction');
          const next = def.model.apply(st, h.level3.apply, rec);
          expect(next).not.toBe(st);
          st = next;
        }
        expect(def.model.check(rec, st).correct).toBe(true);
      }
    }
  }, 120000);
  it('틀린 표시가 있으면 실수 힌트가 먼저 나오고 적용하면 지워진다', () => {
    const rec = POOLS[2][0];
    const wrongCell = rec.solution.findIndex((v) => v === 0);
    let st: HitoriState = def.model.init(rec);
    st = def.model.apply(st, { t: 'set', cells: [wrongCell], v: 1 } satisfies HitoriMove, rec);
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level2.mark.cells).toEqual([wrongCell]);
    st = def.model.apply(st, h.level3.apply, rec);
    expect(st.cells[wrongCell]).toBe(0);
    expect(def.hints.next(rec, st)!.kind).toBe('deduction');
  });
  it('모델은 순수하다: 같은 입력엔 같은 결과, 할 일이 없으면 같은 객체', () => {
    const rec = POOLS[1][0];
    const st = def.model.init(rec);
    const snapshot = JSON.stringify(st);
    expect(def.model.apply(st, { t: 'set', cells: [999], v: 1 }, rec)).toBe(st);
    expect(def.model.apply(st, { t: 'set', cells: [0], v: 0 }, rec)).toBe(st);
    const free = 0;
    const a = def.model.apply(st, { t: 'set', cells: [free], v: 2 }, rec);
    const b = def.model.apply(st, { t: 'set', cells: [free], v: 2 }, rec);
    expect(a).toEqual(b);
    expect(JSON.stringify(st)).toBe(snapshot);
    expect(def.model.check(rec, st)).toEqual({ complete: false, correct: false });
    expect(def.model.check(rec, def.model.solved(rec))).toEqual({ complete: true, correct: true });
    expect(def.autoCheck).toBe(true);
  });
  it('동그라미를 하지 않아도 칠한 칸이 정답과 같으면 완성', () => {
    const rec = POOLS[1][0];
    const cells = rec.solution.map((v) => (v ? 1 : 0));
    expect(def.model.check(rec, { cells }).correct).toBe(true);
  });
});
