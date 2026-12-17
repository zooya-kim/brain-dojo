import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUNDS, type PuzzleRecord, type Round } from '../src/core/types';
import { def, SIZES } from '../src/puzzles/pencil/bridges/kind';
import { countSolutionsB, geoOf, initRange, nextStep, normalize, TECH } from '../src/puzzles/pencil/bridges/logic';
import type { BridgesPuzzle, BridgesSolution, BridgesState } from '../src/puzzles/pencil/bridges/types';

type Rec = PuzzleRecord<BridgesPuzzle, BridgesSolution>;
const load = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `bridges.r${r}.json`), 'utf8'));

function first(p: BridgesPuzzle, maxLevel = 4) {
  const g = geoOf(p);
  const r = initRange(g);
  normalize(g, r);
  return { g, s: nextStep(g, r, maxLevel)! };
}

describe('브릿지 기법', () => {
  it('다리 수 포화: 모서리의 4는 두 이웃에 다리 2개씩', () => {
    const { g, s } = first({ w: 3, h: 3, islands: [[0, 0, 4], [0, 2, 3], [2, 0, 3], [2, 2, 2]] });
    expect(s.tech).toBe('br-sat');
    expect(s.islands).toEqual([0]);
    expect(s.sets.map(([, v]) => v)).toEqual([2, 2]);
    expect(s.sets.every(([p]) => g.pairs[p].a === 0)).toBe(true);
  });
  it('하나 남은 이웃: 이웃이 하나뿐인 1', () => {
    const { s } = first({ w: 3, h: 1, islands: [[0, 0, 1], [0, 2, 1]] });
    expect(s.tech).toBe('br-only');
    expect(s.sets).toEqual([[0, 1]]);
  });
  it('최소 다리 (P2): 이웃 둘인 3은 양쪽에 적어도 1개', () => {
    const { s } = first({ w: 5, h: 3, islands: [[0, 0, 3], [0, 2, 4], [0, 4, 3], [2, 0, 3], [2, 2, 3], [2, 4, 2]] }, 2);
    expect(TECH[s.tech].level).toBeLessThanOrEqual(2);
    const { s: s2 } = first({ w: 3, h: 3, islands: [[0, 0, 3], [0, 2, 2], [2, 0, 2], [2, 2, 1]] });
    expect(s2.tech).toBe('br-min');
    expect(s2.islands).toEqual([0]);
    expect(s2.sets.map(([, v]) => v)).toEqual([1, 1]);
  });
  it('1-1 고립 방지 (P2): 1과 1 사이에는 다리가 없다', () => {
    // 왼쪽 위·아래 1 이 마주 보고, 오른쪽 2·2 가 있다. 1-1 을 이으면 둘만 떨어진다
    const p: BridgesPuzzle = { w: 3, h: 3, islands: [[0, 0, 1], [0, 2, 2], [2, 0, 1], [2, 2, 2]] };
    const g = geoOf(p);
    const r = initRange(g);
    normalize(g, r);
    let s = nextStep(g, r, 2)!;
    for (let k = 0; k < 10 && s.tech !== 'br-iso'; k++) {
      for (const [q, v] of s.sets) if (s.kind === 'lo') r.lo[q] = Math.max(r.lo[q], v);
      normalize(g, r);
      s = nextStep(g, r, 2)!;
    }
    expect(s.tech).toBe('br-iso');
    expect(s.kind).toBe('hi');
    expect(s.sets).toEqual([[g.pairs.findIndex((x) => x.a === 0 && x.b === 2), 0]]);
    expect(countSolutionsB(p, 2)).toBe(1);
  });
  it('해 세기: 두 섬 사이 다리 1·2 둘 다 가능하면 숫자로만 갈린다', () => {
    expect(countSolutionsB({ w: 3, h: 1, islands: [[0, 0, 2], [0, 2, 2]] }, 2)).toBe(1);
    // 네 섬 정사각형, 모두 2: 고리(각 변 1) 또는 두 쌍(2=2, 연결 안 됨) → 고리 하나뿐
    expect(countSolutionsB({ w: 3, h: 3, islands: [[0, 0, 2], [0, 2, 2], [2, 0, 2], [2, 2, 2]] }, 2)).toBe(1);
    // 모두 3: 각 섬 이웃 둘에 1+2 — 돌아가는 방향 두 가지
    expect(countSolutionsB({ w: 3, h: 3, islands: [[0, 0, 3], [0, 2, 3], [2, 0, 3], [2, 2, 3]] }, 2)).toBe(2);
  });
});

describe('브릿지 문제 풀', () => {
  for (const r of ROUNDS) {
    it(`라운드 ${r}: 8개 이상, 유일해·정답·등급·크기`, () => {
      const pool = load(r);
      expect(pool.length).toBeGreaterThanOrEqual(8);
      const seen = new Set<string>();
      for (const rec of pool) {
        expect(rec.puzzle.w).toBe(SIZES[r].size);
        expect(rec.puzzle.islands.length).toBeGreaterThanOrEqual(SIZES[r].islands[0]);
        expect(rec.puzzle.islands.length).toBeLessThanOrEqual(SIZES[r].islands[1]);
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle)!;
        expect(g.tier, rec.id).toBe(r as Round);
        expect(TECH[g.hardest as keyof typeof TECH].level).toBe(r);
        expect(g.hardest).toBe(rec.grade.hardest);
        expect(rec.explanation && rec.explanation.length > 10).toBe(true);
        seen.add(JSON.stringify(rec.puzzle));
      }
      expect(seen.size).toBe(pool.length);
    });
  }
});

describe('브릿지 플레이와 힌트', () => {
  it('힌트 3단계만 따라가면 모든 문제가 풀린다', () => {
    for (const r of ROUNDS) {
      for (const rec of load(r)) {
        let st: BridgesState = def.model.init(rec);
        for (let k = 0; k < 500 && !def.model.check(rec, st).correct; k++) {
          const h = def.hints.next(rec, st);
          expect(h, `${rec.id} 단계 ${k}`).toBeTruthy();
          expect(h!.kind).toBe('deduction');
          const next = def.model.apply(st, h!.level3.apply, rec);
          expect(next).not.toBe(st);
          st = next;
        }
        expect(def.model.check(rec, st).correct, rec.id).toBe(true);
      }
    }
  });

  it('정답보다 많은 다리는 실수 힌트가 먼저 나오고, 적용하면 고쳐진다', () => {
    const rec = load(2)[0];
    const p = rec.solution.findIndex((v) => v < 2);
    let st: BridgesState = def.model.init(rec);
    st = def.model.apply(st, { t: 'set', items: [{ p, v: rec.solution[p] + 1 }] }, rec);
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    st = def.model.apply(st, h.level3.apply, rec);
    expect(st.b[p]).toBe(rec.solution[p]);
  });

  it('모델은 순수하다: 같은 값은 같은 객체, 가로지르는 다리는 거부, 원본 불변', () => {
    const rec = load(4)[0];
    const g = geoOf(rec.puzzle);
    const st = def.model.init(rec);
    const a = def.model.apply(st, { t: 'set', items: [{ p: 0, v: 1 }] }, rec);
    expect(st.b[0]).toBe(0);
    expect(a.b[0]).toBe(1);
    expect(def.model.apply(a, { t: 'set', items: [{ p: 0, v: 1 }] }, rec)).toBe(a);
    expect(def.model.apply(st, { t: 'set', items: [{ p: 999, v: 1 }] }, rec)).toBe(st);
    const crossing = g.pairs.findIndex((x) => x.cross.length > 0);
    if (crossing >= 0) {
      const b = def.model.apply(st, { t: 'set', items: [{ p: crossing, v: 1 }] }, rec);
      expect(def.model.apply(b, { t: 'set', items: [{ p: g.pairs[crossing].cross[0], v: 1 }] }, rec)).toBe(b);
    }
    expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
    expect(def.autoCheck).toBe(true);
  });
});
