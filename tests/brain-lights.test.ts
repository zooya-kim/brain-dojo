import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { def, RANGES } from '../src/puzzles/brain/lights/kind';
import { isDark, minSolve, press } from '../src/puzzles/brain/lights/logic';
import type { LightsPuzzle, LightsSolution, LightsState } from '../src/puzzles/brain/lights/types';
import r1 from '../src/data/lights.r1.json';
import r2 from '../src/data/lights.r2.json';
import r3 from '../src/data/lights.r3.json';
import r4 from '../src/data/lights.r4.json';

type Rec = PuzzleRecord<LightsPuzzle, LightsSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };

describe('라이트 아웃 논리', () => {
  it('가운데를 누르면 십자 모양이 바뀐다', () => {
    const b = press({ size: 3, mode: 'plus', states: 2 }, new Array(9).fill(0), 4);
    expect(b).toEqual([0, 1, 0, 1, 1, 1, 0, 1, 0]);
  });
  it('대각선 모드는 X 모양', () => {
    const b = press({ size: 3, mode: 'x', states: 2 }, new Array(9).fill(0), 4);
    expect(b).toEqual([1, 0, 1, 0, 1, 0, 1, 0, 1]);
  });
  it('3단계는 세 번 누르면 제자리', () => {
    const s = { size: 5, mode: 'plus', states: 3 } as const;
    let b = new Array(25).fill(0);
    for (let k = 0; k < 3; k++) b = press(s, b, 12);
    expect(isDark(b)).toBe(true);
  });
  it('한 번 누른 판의 최소는 1 (3단계 판은 같은 칸을 2번 더 눌러야 해서 2)', () => {
    for (const s of [{ size: 4, mode: 'plus', states: 2 }, { size: 5, mode: 'plus', states: 2 }, { size: 5, mode: 'x', states: 3 }] as const) {
      const b = press(s, new Array(s.size * s.size).fill(0), 6);
      const m = minSolve(s, b)!;
      expect(m.total).toBe(s.states === 3 ? 2 : 1);
      expect(m.counts[6]).toBe(s.states === 3 ? 2 : 1);
    }
  });
  it('5×5 기본 판에서 풀 수 없는 배치를 알아낸다 (한 칸만 켜진 모서리)', () => {
    const b = new Array(25).fill(0);
    b[0] = 1;
    expect(minSolve({ size: 5, mode: 'plus', states: 2 }, b)).toBeNull();
  });
});

describe('라이트 아웃 문제 풀', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 판 모양·최소 횟수 범위`, () => {
      for (const rec of POOLS[r]) {
        expect(def.grader.grade(rec.puzzle)?.tier).toBe(r);
        expect(rec.puzzle.minPresses).toBeGreaterThanOrEqual(RANGES[r][0]);
        expect(rec.puzzle.minPresses).toBeLessThanOrEqual(RANGES[r][1]);
        expect(rec.explanation).toBeTruthy();
      }
    });
  }
  it('라운드 4는 변형(대각선 또는 3단계)만', () => {
    expect(POOLS[4].every((x) => x.puzzle.mode === 'x' || x.puzzle.states === 3)).toBe(true);
  });
});

describe('라이트 아웃 플레이', () => {
  it('힌트 3단계만 따라가면 최소 횟수로 끝난다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      const rec = POOLS[r][0];
      let st: LightsState = def.model.init(rec);
      for (let k = 0; k < 40 && !def.model.check(rec, st).correct; k++) {
        const h = def.hints.next(rec, st)!;
        st = def.model.apply(st, h.level3.apply, rec);
      }
      expect(def.model.check(rec, st).correct).toBe(true);
      expect(st.presses.length).toBe(rec.puzzle.minPresses);
      expect(def.hints.next(rec, st)).toBeNull();
    }
  });
  it('엉뚱하게 눌러도 힌트가 현재 판의 최소 풀이를 안내한다', () => {
    const rec = POOLS[3][0];
    let st: LightsState = def.model.init(rec);
    st = def.model.apply(st, { t: 'press', i: 0 }, rec);
    st = def.model.apply(st, { t: 'press', i: 24 }, rec);
    let n = 0;
    while (!def.model.check(rec, st).correct && n++ < 40) st = def.model.apply(st, def.hints.next(rec, st)!.level3.apply, rec);
    expect(isDark(st.board)).toBe(true);
  });
  it('잘못된 이동은 같은 상태를 돌려준다, 포기 상태는 정답', () => {
    const rec = POOLS[1][0];
    const st = def.model.init(rec);
    expect(def.model.apply(st, { t: 'press', i: 99 }, rec)).toBe(st);
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
    expect(def.autoCheck).toBe(true);
  });
});
