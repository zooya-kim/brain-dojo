import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { def, nextMove, RANGES } from '../src/puzzles/brain/sliding/kind';
import { goalOf, heuristic, idaStar, isGoal, isSolvable, slideFrom, weightedAStar } from '../src/puzzles/brain/sliding/logic';
import type { SlidingPuzzle, SlidingSolution, SlidingState } from '../src/puzzles/brain/sliding/types';
import r1 from '../src/data/sliding.r1.json';
import r2 from '../src/data/sliding.r2.json';
import r3 from '../src/data/sliding.r3.json';
import r4 from '../src/data/sliding.r4.json';

type Rec = PuzzleRecord<SlidingPuzzle, SlidingSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };

describe('슬라이딩 논리', () => {
  it('목표 판은 0수, 휴리스틱 0', () => {
    expect(idaStar(goalOf(4), 4)!.path).toEqual([]);
    expect(heuristic(goalOf(3), 3)).toBe(0);
  });
  it('알려진 8퍼즐: 가장 어려운 배치(31수)', () => {
    const hardest = [8, 6, 7, 2, 5, 4, 3, 0, 1];
    expect(idaStar(hardest, 3)!.path.length).toBe(31);
  });
  it('홀짝: 14·15 바꾼 15퍼즐은 풀 수 없다', () => {
    const t = goalOf(4);
    [t[13], t[14]] = [t[14], t[13]];
    expect(isSolvable(t, 4)).toBe(false);
    expect(isSolvable(goalOf(4), 4)).toBe(true);
  });
  it('같은 줄을 누르면 여러 타일이 한꺼번에 밀린다', () => {
    const r = slideFrom(goalOf(3), 3, 6)!; // 빈칸(8) 에서 같은 줄 왼쪽 끝(6)
    expect(r.moved).toEqual([8, 7]);
    expect(r.tiles).toEqual([1, 2, 3, 4, 5, 6, 0, 7, 8]);
    expect(slideFrom(goalOf(3), 3, 0)).toBeNull();
  });
  it('가중 A* 는 (최적이 아니어도) 해를 찾는다', () => {
    const rec = POOLS[4][0];
    const path = weightedAStar(rec.puzzle.tiles, 4, 2, 200_000);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThanOrEqual(rec.puzzle.optimal);
  });
});

describe('슬라이딩 문제 풀', () => {
  for (const r of [1, 2, 3, 4] as Round[]) {
    it(`라운드 ${r}: 크기·최적 수 범위`, () => {
      for (const rec of POOLS[r]) {
        expect(rec.puzzle.size).toBe(r <= 2 ? 3 : 4);
        expect(rec.puzzle.optimal).toBeGreaterThanOrEqual(RANGES[r][0]);
        expect(rec.puzzle.optimal).toBeLessThanOrEqual(RANGES[r][1]);
        expect(rec.solution.length).toBe(rec.puzzle.optimal);
      }
    });
  }
});

describe('슬라이딩 플레이', () => {
  it('힌트만 따라가면 최적 수로 맞춘다 (모든 라운드 첫 문제)', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      const rec = POOLS[r][0];
      let st: SlidingState = def.model.init(rec);
      for (let k = 0; k < 80 && !isGoal(st.tiles); k++) st = def.model.apply(st, def.hints.next(rec, st)!.level3.apply, rec);
      expect(def.model.check(rec, st).correct).toBe(true);
      expect(st.moves).toBe(rec.puzzle.optimal);
    }
  });
  it('최적 경로를 벗어나도 8퍼즐 힌트는 정확하다', () => {
    const rec = POOLS[2][0];
    let st: SlidingState = def.model.init(rec);
    // 경로와 다른 한 수
    const b = st.tiles.indexOf(0);
    const alt = [b - 1, b + 1, b - 3, b + 3].find((c) => slideFrom(st.tiles, 3, c) && st.tiles[c] !== rec.solution[0])!;
    st = def.model.apply(st, { t: 'tap', cell: alt }, rec);
    const nm = nextMove(rec, st.tiles)!;
    expect(nm.exact).toBe(true);
    expect(nm.left).toBe(idaStar(st.tiles, 3)!.path.length);
  });
  it('잘못된 탭은 같은 상태, 포기 상태는 정답', () => {
    const rec = POOLS[3][0];
    const st = def.model.init(rec);
    const b = st.tiles.indexOf(0);
    const far = [0, 3, 12, 15].find((c) => Math.floor(c / 4) !== Math.floor(b / 4) && c % 4 !== b % 4)!;
    expect(def.model.apply(st, { t: 'tap', cell: far }, rec)).toBe(st);
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
  });
});
