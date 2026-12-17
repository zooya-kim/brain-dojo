import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { def } from '../src/puzzles/brain/river/kind';
import { constraintKinds, crossProblem, optimum } from '../src/puzzles/brain/river/logic';
import type { RiverPuzzle, RiverSolution, RiverState } from '../src/puzzles/brain/river/types';
import r1 from '../src/data/river.r1.json';
import r2 from '../src/data/river.r2.json';
import r3 from '../src/data/river.r3.json';
import r4 from '../src/data/river.r4.json';

type Rec = PuzzleRecord<RiverPuzzle, RiverSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };

const base = { title: 't', story: '', limit: 1 } as const;
const wolfGoat: RiverPuzzle = {
  ...base, kind: 'boat', capacity: 2,
  entities: [{ name: '농부', rower: true }, { name: '늑대', rower: false }, { name: '염소', rower: false }, { name: '양배추', rower: false }],
  conflicts: [{ a: 1, b: 2, guards: [0] }, { a: 2, b: 3, guards: [0] }],
};
const missionaries: RiverPuzzle = {
  ...base, kind: 'boat', capacity: 2,
  entities: Array.from({ length: 6 }, (_, i) => ({ name: `${i}`, rower: true })),
  outnumber: { weak: [0, 1, 2], strong: [3, 4, 5], weakName: '선교사', strongName: '식인종' },
};
const torch: RiverPuzzle = {
  ...base, kind: 'bridge', capacity: 2,
  entities: [1, 2, 5, 10].map((t) => ({ name: `${t}`, rower: true, time: t })),
};

describe('강 건너기 엔진', () => {
  it('늑대·염소·양배추 = 7번', () => expect(optimum(wolfGoat)!.cost).toBe(7));
  it('선교사와 식인종 3·3 = 11번', () => expect(optimum(missionaries)!.cost).toBe(11));
  it('손전등 다리 1·2·5·10 = 17분', () => expect(optimum(torch)!.cost).toBe(17));
  it('불법 이동은 이유를 알려 준다', () => {
    expect(crossProblem(wolfGoat, 0, 0, [0, 1])).toMatch(/염소와 양배추가 농부 없이/);
    expect(crossProblem(wolfGoat, 0, 0, [1])).toMatch(/농부만 저을 수/);
    expect(crossProblem(wolfGoat, 0, 0, [0, 1, 2])).toMatch(/둘까지만/);
    expect(crossProblem(wolfGoat, 0, 0, [0, 2])).toBeNull();
  });
  it('제약 종류 판정', () => {
    expect(constraintKinds(wolfGoat)).toEqual(['conflict']);
    expect(constraintKinds(torch)).toEqual(['time']);
  });
});

describe('강 건너기 문제 풀', () => {
  it('라운드별 제약·최솟값 기준', () => {
    for (const rec of POOLS[1]) expect(rec.puzzle.limit >= 7 && rec.puzzle.limit <= 10 && rec.puzzle.kind === 'boat').toBe(true);
    for (const rec of POOLS[2]) expect(rec.puzzle.limit >= 11 && rec.puzzle.limit <= 17 && rec.puzzle.kind === 'boat').toBe(true);
    for (const rec of POOLS[3]) expect(constraintKinds(rec.puzzle)).toEqual(['time']);
    for (const rec of POOLS[4]) expect(constraintKinds(rec.puzzle).length).toBeGreaterThanOrEqual(2);
  });
  it('라운드마다 주제가 여럿 섞여 있다', () => {
    for (const r of [1, 2, 4] as Round[]) {
      const themes = new Set(POOLS[r].map((x) => (x.meta?.note ?? '').split(' ')[0]));
      expect(themes.size).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('강 건너기 플레이', () => {
  it('태우고 건너기 → 힌트로 끝까지, 제한 안에 정답', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      for (const rec of POOLS[r].slice(0, 3)) {
        let st: RiverState = def.model.init(rec);
        for (let k = 0; k < 40 && !def.model.check(rec, st).correct; k++) st = def.model.apply(st, def.hints.next(rec, st)!.level3.apply, rec);
        expect(def.model.check(rec, st).correct).toBe(true);
        expect(st.cost).toBe(rec.puzzle.limit);
      }
    }
  });
  it('load 로 태운 뒤 cross 하면 같은 결과', () => {
    const rec = POOLS[1][0];
    const first = rec.solution[0];
    let st: RiverState = def.model.init(rec);
    for (const e of first) st = def.model.apply(st, { t: 'load', e }, rec);
    expect(st.load).toEqual(first);
    st = def.model.apply(st, { t: 'cross' }, rec);
    expect(st.log).toEqual([first]);
    expect(st.load).toEqual([]);
  });
  it('헛돌아 제한을 넘길 상황이면 힌트가 되돌리기를 권한다', () => {
    const rec = POOLS[2][0];
    let st: RiverState = def.model.init(rec);
    // 최적 첫 수를 두고 그대로 되돌아오기를 반복해 낭비한다
    const a = rec.solution[0];
    for (let k = 0; k < rec.puzzle.limit; k++) {
      const next = def.model.apply(st, { t: 'cross', who: a }, rec);
      if (next === st) break;
      st = next;
    }
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    const back = def.model.apply(st, h.level3.apply!, rec);
    expect(back.log.length).toBeLessThan(st.log.length);
    let s2 = back;
    for (let k = 0; k < 40 && !def.model.check(rec, s2).correct; k++) s2 = def.model.apply(s2, def.hints.next(rec, s2)!.level3.apply, rec);
    expect(def.model.check(rec, s2).correct).toBe(true);
  });
  it('포기 상태는 정답, 불법 건너기는 같은 상태', () => {
    const rec = POOLS[4][0];
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
    const st = def.model.init(rec);
    expect(def.model.apply(st, { t: 'cross', who: [] }, rec)).toBe(st);
  });
});
