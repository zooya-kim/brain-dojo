import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord, Round } from '../src/core/types';
import { makeLayout } from '../src/puzzles/pencil/nurikabe/generator';
import { def } from '../src/puzzles/pencil/nurikabe/kind';
import {
  countNuri, ctxOf, isNuriSolution, logicSolve, TECHS, whiteComps, type Known, type TechId,
} from '../src/puzzles/pencil/nurikabe/logic';
import type { NuriMove, NuriPuzzle, NuriSolution, NuriState } from '../src/puzzles/pencil/nurikabe/types';
import r1 from '../src/data/nurikabe.r1.json';
import r2 from '../src/data/nurikabe.r2.json';
import r3 from '../src/data/nurikabe.r3.json';
import r4 from '../src/data/nurikabe.r4.json';

type Rec = PuzzleRecord<NuriPuzzle, NuriSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };

/** 숫자 = 단서, # = 바다, o = 섬(점), . = 모름 */
function board(rows: string[]): { p: NuriPuzzle; k: Known } {
  const h = rows.length, w = rows[0].length;
  const clues: number[] = [];
  const k = new Int8Array(w * h).fill(-1);
  rows.join('').split('').forEach((ch, i) => {
    const d = Number(ch);
    clues.push(Number.isInteger(d) && ch !== '.' ? d : 0);
    if (clues[i] > 0 || ch === 'o') k[i] = 0;
    else if (ch === '#') k[i] = 1;
  });
  return { p: { w, h, clues }, k };
}
function run(tech: TechId, rows: string[]) {
  const { p, k } = board(rows);
  const c = ctxOf(p);
  return TECHS[tech](c, k, whiteComps(c, k));
}

describe('누리카베 기법', () => {
  it('완성된 섬 닫기', () => {
    const s = run('nk-complete', ['2o..', '....']);
    expect(s?.v).toBe(1);
    expect(s?.cells).toEqual([2, 4, 5]);
  });
  it('두 섬 사이', () => {
    const s = run('nk-between', ['2.2', '...']);
    expect(s).toMatchObject({ v: 1, cells: [1] });
  });
  it('2×2 바다 금지', () => {
    const s = run('nk-pool', ['##1', '#..', '...']);
    expect(s).toMatchObject({ v: 0, cells: [4] });
  });
  it('섬 출구 하나', () => {
    const s = run('nk-exit', ['3#..', '....']);
    expect(s).toMatchObject({ v: 0, cells: [4] });
  });
  it('먼 칸은 바다', () => {
    const s = run('nk-far', ['2....', '.....']);
    expect(s?.v).toBe(1);
    expect(s?.cells).toEqual([2, 3, 4, 6, 7, 8, 9]);
  });
  it('닿을 수 없는 칸 (바다를 돌아가야 함)', () => {
    const s = run('nk-unreach', ['3#.', '.#.', '...']);
    expect(s?.v).toBe(1);
    expect(s?.cells).toContain(2);
    expect(run('nk-far', ['3#.', '.#.', '...'])?.cells ?? []).not.toContain(2);
  });
  it('바다 출구 하나', () => {
    const s = run('nk-sea-exit', ['#2.', '...', '...']);
    expect(s).toMatchObject({ v: 1, cells: [3] });
  });
  it('한 칸 남은 섬: 두 후보에 모두 닿는 칸은 바다', () => {
    const s = run('nk-two-ways', ['2..', '...', '...']);
    expect(s).toMatchObject({ v: 1, cells: [4], variant: 'common' });
  });
  it('섬 모양 따지기: 모든 모양에 들어가는 칸', () => {
    const s = run('nk-enum', ['3...', '####']);
    expect(s).toMatchObject({ v: 0, variant: 'in' });
    expect(s?.cells).toEqual([1, 2]);
  });
  it('바다 끊김 방지', () => {
    const s = run('nk-sea-cut', ['#.#', '2..']);
    expect(s).toMatchObject({ v: 1, cells: [1] });
  });
  it('가정·모순: P3까지 막힌 R4 문제에서 정답과 맞는 한 수를 찾는다', () => {
    const rec = POOLS[4].find((r) => r.grade.hardest === 'nk-assume')!;
    expect(rec).toBeTruthy();
    const stuck = logicSolve(rec.puzzle, undefined, 3);
    expect(stuck.solved).toBe(false);
    const c = ctxOf(rec.puzzle);
    const s = TECHS['nk-assume'](c, stuck.k, whiteComps(c, stuck.k))!;
    expect(s).toBeTruthy();
    for (const x of s.cells) expect(rec.solution[x]).toBe(s.v);
  });
});

describe('누리카베 전수 탐색', () => {
  it('작은 판에서 모든 칠하기를 다 세어 본 결과와 같다', () => {
    const rng = createRng(77);
    const W = 5, H = 4, N = W * H;
    let tested = 0;
    for (let t = 0; t < 40; t++) {
      const L = makeLayout(W, H, rng, 4, 0.4);
      if (!L) continue;
      const clues = new Array(N).fill(0);
      const seen = new Set<number>();
      for (let i = 0; i < N; i++) if (L.island[i] >= 0 && !seen.has(L.island[i])) { seen.add(L.island[i]); clues[i] = L.sizes[L.island[i]]; }
      const p = { w: W, h: H, clues };
      let brute = 0;
      for (let m = 0; m < 1 << N; m++) {
        if (isNuriSolution(p, Array.from({ length: N }, (_, i) => (m >> i) & 1))) brute++;
      }
      expect(countNuri(p, 1000)).toBe(brute);
      if (brute === 1) {
        const r = logicSolve(p);
        if (r.solved) expect(Array.from(r.k)).toEqual(L.sea);
      }
      tested++;
    }
    expect(tested).toBeGreaterThan(20);
  });
});

describe('누리카베 문제 풀', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 유일해·정답·등급 재검사`, () => {
      expect(POOLS[r].length).toBeGreaterThanOrEqual(8);
      const size = { 1: 6, 2: 8, 3: 10, 4: 12 }[r];
      for (const rec of POOLS[r]) {
        expect(rec.puzzle.w).toBe(size);
        expect(def.validator.countSolutions(rec.puzzle, 2)).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution)).toBe(true);
        const g = def.grader.grade(rec.puzzle)!;
        expect(g.tier).toBe(r);
        expect(g.hardest).toBe(rec.grade.hardest);
      }
    });
  }
});

describe('누리카베 플레이', () => {
  it('힌트 3단계만 적용해도 모든 문제가 풀린다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      for (const rec of POOLS[r]) {
        let st: NuriState = def.model.init(rec);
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
    const wrongCell = rec.solution.findIndex((v, i) => v === 0 && rec.puzzle.clues[i] === 0);
    let st: NuriState = def.model.init(rec);
    st = def.model.apply(st, { t: 'set', cells: [wrongCell], v: 1 } satisfies NuriMove, rec);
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
    const clue = rec.puzzle.clues.findIndex((v) => v > 0);
    expect(def.model.apply(st, { t: 'set', cells: [clue], v: 1 }, rec)).toBe(st);
    expect(def.model.apply(st, { t: 'set', cells: [999], v: 1 }, rec)).toBe(st);
    expect(def.model.apply(st, { t: 'set', cells: [0], v: 0 }, rec)).toBe(st);
    const free = rec.puzzle.clues.findIndex((v) => v === 0);
    const a = def.model.apply(st, { t: 'set', cells: [free], v: 2 }, rec);
    const b = def.model.apply(st, { t: 'set', cells: [free], v: 2 }, rec);
    expect(a).toEqual(b);
    expect(JSON.stringify(st)).toBe(snapshot);
    expect(def.model.check(rec, st)).toEqual({ complete: false, correct: false });
    expect(def.model.check(rec, def.model.solved(rec))).toEqual({ complete: true, correct: true });
    expect(def.autoCheck).toBe(true);
  });
  it('점을 찍지 않아도 칠한 칸이 정답과 같으면 완성', () => {
    const rec = POOLS[1][0];
    const cells = rec.solution.map((v) => (v ? 1 : 0));
    expect(def.model.check(rec, { cells }).correct).toBe(true);
  });
});
