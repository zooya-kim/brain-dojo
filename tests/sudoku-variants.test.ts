import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { catalogByType } from '../src/puzzles/catalog';
import { ALL, bit, CLASSIC, EVEN, geometryOf, parseGrid } from '../src/puzzles/sudoku/grid';
import { sudokuHints } from '../src/puzzles/sudoku/hints';
import { isClassicHard, logicSolve } from '../src/puzzles/sudoku/logic/solver';
import {
  basicCandidates, cageCombo, hiddenSingle, innieOutie, type LState, TECH_TIER,
} from '../src/puzzles/sudoku/logic/techniques';
import { conflicts, sudokuModel, type SudokuState } from '../src/puzzles/sudoku/model';
import { TECHNIQUE_INFO } from '../src/puzzles/sudoku/techniqueInfo';
import { countVariant, type SudokuPuzzle } from '../src/puzzles/sudoku/validator';
import r1 from '../src/data/sudokuv.r1.json';
import r2 from '../src/data/sudokuv.r2.json';
import r3 from '../src/data/sudokuv.r3.json';
import r4 from '../src/data/sudokuv.r4.json';

type Rec = PuzzleRecord<SudokuPuzzle, string>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };
const EMPTY = '0'.repeat(81);

describe('대각선·짝홀: 초기 후보', () => {
  it('대각선 칸은 대각선에 놓인 숫자를 후보에서 뺀다 (클래식은 빼지 않음)', () => {
    const v = new Array(81).fill(0);
    v[0] = 5; // 1행 1열 (↘ 대각선)
    const geo = geometryOf({ variant: 'diagonal' });
    expect(basicCandidates(v, geo)[80] & bit(5)).toBe(0); // 9행 9열
    expect(basicCandidates(v, geo)[40] & bit(5)).toBe(0); // 가운데
    expect(basicCandidates(v)[80] & bit(5)).toBeTruthy();
    expect(basicCandidates(v, geo)[8] & bit(5)).toBe(0); // 같은 행
    expect(basicCandidates(v, geo)[64] & bit(5)).toBeTruthy(); // ↙ 대각선(8행 2열)은 상관없음
  });

  it('대각선이 단위가 되어 히든 싱글을 만든다', () => {
    const geo = geometryOf({ variant: 'diagonal' });
    const s: LState = { values: new Array(81).fill(0), cands: new Array(81).fill(ALL), geo };
    // ↘ 대각선에서 7이 들어갈 자리를 9행 9열만 남긴다 (상자·행·열은 열어 둠)
    for (let i = 0; i < 8; i++) s.cands[i * 10] &= ~bit(7);
    const step = hiddenSingle(s);
    expect(step?.place).toEqual({ cell: 80, digit: 7 });
    expect(step?.units).toEqual([27]);
  });

  it('짝홀: 회색 칸의 초기 후보는 짝수뿐', () => {
    const geo = geometryOf({ variant: 'evenodd', even: [0, 10] });
    const c = basicCandidates(new Array(81).fill(0), geo);
    expect(c[0]).toBe(EVEN);
    expect(c[10]).toBe(EVEN);
    expect(c[1]).toBe(ALL);
  });

  it('클래식 구조는 기존 배열을 그대로 쓴다', () => {
    expect(geometryOf({ grid: EMPTY } as SudokuPuzzle)).toBe(CLASSIC);
    expect(CLASSIC.units.length).toBe(27);
  });
});

describe('킬러 기법', () => {
  it('케이지 조합: 합이 3인 두 칸 케이지는 1과 2뿐', () => {
    const geo = geometryOf({ variant: 'killer', cages: [{ cells: [0, 1], sum: 3 }] });
    const s: LState = { values: new Array(81).fill(0), cands: new Array(81).fill(ALL), geo };
    const step = cageCombo(s)!;
    expect(step.tech).toBe('cage-combo');
    expect(step.info?.cage?.combos).toEqual([[1, 2]]);
    const removed = new Set(step.elim!.filter((e) => e.cell === 0).map((e) => e.digit));
    expect([...removed].sort()).toEqual([3, 4, 5, 6, 7, 8, 9]);
    const hint = sudokuHints.next(
      { id: 't', type: 'sudokuv', round: 3, puzzle: { grid: EMPTY, variant: 'killer', cages: [{ cells: [0, 1], sum: 3 }] }, solution: '', grade: { tier: 3, hardest: '', techniqueCounts: {}, score: 0 } },
      { values: new Array(81).fill(0), notes: new Array(81).fill(0), autoCandidates: false },
    );
    expect(hint?.level3.text).toContain('합이 3인 두 칸 케이지는 1과 2뿐이에요');
  });

  it('케이지 조합: 꼭 들어가는 숫자는 케이지를 보는 바깥 칸에서 지운다', () => {
    // 1행 1~2열 합 17 → 8·9, 둘 다 1행이므로 1행 나머지에서 8·9 제거
    const geo = geometryOf({ variant: 'killer', cages: [{ cells: [0, 1], sum: 17 }] });
    const cands = new Array(81).fill(ALL);
    cands[0] = cands[1] = bit(8) | bit(9);
    const step = cageCombo({ values: new Array(81).fill(0), cands, geo })!;
    expect(step.info?.cage?.kind).toBe('required');
    expect(step.elim!.some((e) => e.cell === 5 && e.digit === step.digits[0])).toBe(true);
  });

  it('케이지 조합: 마지막 한 칸은 합에서 나머지를 뺀 수', () => {
    const geo = geometryOf({ variant: 'killer', cages: [{ cells: [0, 1, 2], sum: 10 }] });
    const v = new Array(81).fill(0);
    v[0] = 1; v[1] = 2;
    const step = cageCombo({ values: v, cands: basicCandidates(v, geo), geo })!;
    expect(step.place).toEqual({ cell: 2, digit: 7 });
  });

  it('45 규칙: 1행 안에 완전히 든 케이지 합으로 걸친 칸 하나가 정해진다', () => {
    // 1행: 1~8열은 케이지 4개(합 36), 9열은 2행으로 걸친 케이지 → 1행 9열 = 45 − 36 = 9
    const cages = [
      { cells: [0, 1], sum: 3 }, { cells: [2, 3], sum: 7 }, { cells: [4, 5], sum: 11 }, { cells: [6, 7], sum: 15 },
      { cells: [8, 17], sum: 10 },
    ];
    const geo = geometryOf({ variant: 'killer', cages });
    const s: LState = { values: new Array(81).fill(0), cands: new Array(81).fill(ALL), geo };
    const step = innieOutie(s)!;
    expect(step.tech).toBe('innie-outie');
    expect(step.place).toEqual({ cell: 8, digit: 9 });
    expect(step.info?.cage?.region).toBe('1행');
    expect(TECH_TIER['innie-outie']).toBe(3);
    expect(TECH_TIER['cage-combo']).toBe(3);
  });

  it('도감에 두 기법 설명이 있다 (케이지 조합, 45 규칙)', () => {
    expect(TECHNIQUE_INFO.find((t) => t.id === 'cage-combo')?.name).toBe('케이지 조합');
    expect(TECHNIQUE_INFO.find((t) => t.id === 'innie-outie')?.name).toBe('45 규칙');
  });

  it('완성된 케이지의 합이 틀리면 충돌로 표시', () => {
    const geo = geometryOf({ variant: 'killer', cages: [{ cells: [0, 1], sum: 3 }] });
    const v = new Array(81).fill(0);
    v[0] = 1; v[1] = 3;
    expect(conflicts(v, geo).has(0)).toBe(true);
  });
});

describe('스도쿠 변형 문제 풀', () => {
  const cat = catalogByType('sudokuv')!;
  it('라운드별 8개 이상, 구성 비율 (R1·R2 대각선+짝홀, R3·R4 킬러 4개 이상)', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      const pool = POOLS[r];
      expect(pool.length).toBeGreaterThanOrEqual(8);
      const vs = pool.map((x) => x.puzzle.variant);
      if (r <= 2) expect(vs.every((v) => v === 'diagonal' || v === 'evenodd')).toBe(true);
      else expect(vs.filter((v) => v === 'killer').length).toBeGreaterThanOrEqual(4);
      expect(new Set(vs).size).toBeGreaterThanOrEqual(2);
    }
  });

  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 유일해·정답·등급 재검증`, () => {
      for (const rec of POOLS[r]) {
        expect(cat.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(cat.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = cat.grader!.grade(rec.puzzle)!;
        expect(g.tier, rec.id).toBe(r);
        expect(g.hardest, rec.id).toBe(rec.grade.hardest);
        if (rec.puzzle.variant === 'killer') {
          expect(g.techniqueCounts['cage-combo'], rec.id).toBeTruthy();
          expect(g.techniqueCounts['innie-outie'], rec.id).toBeTruthy();
        }
        // 솔버의 어떤 단계도 정답과 모순되지 않는다
        const sol = parseGrid(rec.solution);
        for (const st of logicSolve(parseGrid(rec.puzzle.grid), { geo: geometryOf(rec.puzzle) }).steps) {
          if (st.place) expect(sol[st.place.cell]).toBe(st.place.digit);
          for (const e of st.elim ?? []) expect(sol[e.cell]).not.toBe(e.digit);
        }
      }
    });
  }

  it('킬러는 단서가 거의 없다 (4개 이하)', () => {
    for (const rec of [...POOLS[3], ...POOLS[4]].filter((x) => x.puzzle.variant === 'killer')) {
      expect(parseGrid(rec.puzzle.grid).filter((d) => d).length, rec.id).toBeLessThanOrEqual(4);
      expect(countVariant(parseGrid(rec.puzzle.grid), geometryOf(rec.puzzle), 2)).toBe(1);
    }
  });
});

describe('스도쿠 변형 힌트로 끝까지 풀기', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 힌트 3단계 적용만으로 정답, 힌트 단계가 등급과 맞다`, () => {
      for (const rec of POOLS[r]) {
        let st: SudokuState = sudokuModel.init(rec);
        const seen = new Set<string>();
        for (let i = 0; i < 800; i++) {
          if (sudokuModel.check(rec, st).correct) break;
          const h = sudokuHints.next(rec, st)!;
          expect(h, `${rec.id}: 힌트가 끊기면 안 됨`).toBeTruthy();
          expect(h.kind).toBe('deduction');
          expect(h.level3.text.length).toBeGreaterThan(10);
          if (h.level2.techniqueId) seen.add(h.level2.techniqueId);
          st = sudokuModel.apply(st, h.level3.apply!, rec);
        }
        expect(sudokuModel.check(rec, st).correct, rec.id).toBe(true);
        const ids = [...seen];
        const tier = rec.puzzle.variant === 'killer' && ids.some(isClassicHard)
          ? 4 : Math.max(...ids.map((id) => TECH_TIER[id as keyof typeof TECH_TIER]));
        expect(tier, rec.id).toBe(r);
      }
    });
  }

  it('틀린 숫자가 있으면 그것부터 알려 준다 (킬러)', () => {
    const rec = POOLS[3].find((x) => x.puzzle.variant === 'killer')!;
    const sol = parseGrid(rec.solution);
    let st = sudokuModel.init(rec);
    const empty = st.values.findIndex((v) => v === 0);
    st = sudokuModel.apply(st, { t: 'set', cell: empty, d: (sol[empty] % 9) + 1 }, rec);
    const h = sudokuHints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level2.mark.cells).toEqual([empty]);
    expect(h.level3.apply).toEqual({ t: 'set', cell: empty, d: 0 });
  });

  it('후보 채우기는 변형 규칙을 반영한다 (짝홀 회색 칸은 짝수만)', () => {
    const rec = POOLS[1].find((x) => x.puzzle.variant === 'evenodd')!;
    const st = sudokuModel.apply(sudokuModel.init(rec), { t: 'autofill' }, rec);
    for (const c of rec.puzzle.even!) if (!st.values[c]) expect(st.notes[c] & ~EVEN).toBe(0);
  });

  it('모델은 순수하다 (같은 입력 → 같은 결과, 원래 상태 불변)', () => {
    const rec = POOLS[4][0];
    const s0 = sudokuModel.init(rec);
    const copy = JSON.stringify(s0);
    const empty = s0.values.findIndex((v) => v === 0);
    const a = sudokuModel.apply(s0, { t: 'set', cell: empty, d: 1 }, rec);
    const b = sudokuModel.apply(s0, { t: 'set', cell: empty, d: 1 }, rec);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(s0)).toBe(copy);
  });
});
