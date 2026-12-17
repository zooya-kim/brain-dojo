import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUNDS, type PuzzleRecord, type Round } from '../src/core/types';
import { geoOf } from '../src/puzzles/pencil/slitherlink/geo';
import { def, SIZES } from '../src/puzzles/pencil/slitherlink/kind';
import { countSolutionsP, nextStep, TECH } from '../src/puzzles/pencil/slitherlink/solver';
import type { SlitherMove, SlitherPuzzle, SlitherSolution, SlitherState } from '../src/puzzles/pencil/slitherlink/types';

type Rec = PuzzleRecord<SlitherPuzzle, SlitherSolution>;
const load = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `slitherlink.r${r}.json`), 'utf8'));
const empty = (p: SlitherPuzzle) => new Int8Array(geoOf(p.w, p.h).ne);

describe('슬리더링크 기법', () => {
  it('0 주변 지우기', () => {
    const p = { w: 3, h: 3, clues: '....0....' };
    const s = nextStep(p, empty(p))!;
    expect(s.tech).toBe('sl-zero');
    expect(s.sets.map(([, v]) => v)).toEqual([2, 2, 2, 2]);
    expect(s.sets.map(([e]) => e).sort((a, b) => a - b)).toEqual([...geoOf(3, 3).cellEdges[4]].sort((a, b) => a - b));
  });
  it('모서리의 3은 바깥 두 변이 선, 1은 ×', () => {
    const g = geoOf(3, 3);
    const s3 = nextStep({ w: 3, h: 3, clues: '3........' }, new Int8Array(g.ne))!;
    expect(s3.tech).toBe('sl-corner');
    expect(s3.sets).toEqual([[g.cellEdges[0][0], 1], [g.cellEdges[0][2], 1]]);
    const s1 = nextStep({ w: 3, h: 3, clues: '1........' }, new Int8Array(g.ne))!;
    expect(s1.tech).toBe('sl-corner');
    expect(s1.sets.every(([, v]) => v === 2)).toBe(true);
  });
  it('모서리의 2는 옆으로 이어지는 판 테두리 변이 선', () => {
    const g = geoOf(3, 3);
    const s = nextStep({ w: 3, h: 3, clues: '2........' }, new Int8Array(g.ne))!;
    expect(s.tech).toBe('sl-corner');
    expect(s.sets.sort()).toEqual([[g.cellEdges[1][0], 1], [g.cellEdges[3][2], 1]].sort());
  });
  it('붙은 3-3: 사이 변과 양 끝 변이 선, 연장선은 ×', () => {
    const g = geoOf(4, 4);
    const s = nextStep({ w: 4, h: 4, clues: '.....33.........' }, new Int8Array(g.ne))!;
    expect(s.tech).toBe('sl-33');
    const lines = s.sets.filter(([, v]) => v === 1).map(([e]) => e).sort((a, b) => a - b);
    expect(lines).toEqual([g.cellEdges[5][2], g.cellEdges[5][3], g.cellEdges[6][3]].sort((a, b) => a - b));
    expect(s.sets.filter(([, v]) => v === 2).map(([e]) => e).sort((a, b) => a - b)).toEqual([g.cellEdges[1][3], g.cellEdges[9][3]].sort((a, b) => a - b));
  });
  it('꼭짓점 규칙: 선 이어 가기와 막다른 꼭짓점', () => {
    const p = { w: 2, h: 2, clues: '....' };
    const g = geoOf(2, 2);
    const ed = new Int8Array(g.ne);
    ed[0] = 1; // 왼쪽 위 칸의 위 변: 판 모서리 점 (0,0) 에는 남은 변이 하나
    const s = nextStep(p, ed)!;
    expect(s.tech).toBe('sl-dot-extend');
    expect(s.sets[0][1]).toBe(1);
    const ed2 = new Int8Array(g.ne);
    ed2[0] = 2;
    expect(nextStep(p, ed2)!.tech).toBe('sl-dot-dead');
  });
  it('작은 고리 방지 (P2): 다른 선이 있으면 두 끝을 잇지 않는다', () => {
    const p = { w: 4, h: 4, clues: '................' };
    const g = geoOf(4, 4);
    const ed = new Int8Array(g.ne);
    // 칸 5(1행1열)의 위·왼·오른쪽 변 = 아래 변만 비운 ㄷ자. 멀리 다른 선 하나.
    const [t, , l, r] = g.cellEdges[5];
    ed[t] = 1; ed[l] = 1; ed[r] = 1;
    ed[g.cellEdges[15][1]] = 1;
    // 기본 규칙이 먼저 걸리지 않도록 P2 만 본다
    let s = nextStep(p, ed, 2)!;
    for (let k = 0; k < 50 && s && TECH[s.tech].level === 1; k++) {
      for (const [e, v] of s.sets) ed[e] = v;
      s = nextStep(p, ed, 2)!;
    }
    expect(s).toBeTruthy();
    expect(s.tech).toBe('sl-loop');
    expect(s.sets).toEqual([[g.cellEdges[5][1], 2]]);
  });
  it('해 세기: 단서 없는 판은 해가 여럿, 단서가 모순이면 0', () => {
    expect(countSolutionsP({ w: 2, h: 2, clues: '....' }, 2)).toBe(2);
    expect(countSolutionsP({ w: 2, h: 2, clues: '3333' }, 2)).toBe(0);
    expect(countSolutionsP({ w: 1, h: 1, clues: '.' }, 5)).toBe(1);
  });
});

describe('슬리더링크 문제 풀', () => {
  const level: Record<Round, number> = { 1: 1, 2: 2, 3: 3, 4: 4 };
  for (const r of ROUNDS) {
    it(`라운드 ${r}: 8개 이상, 유일해·정답·등급·크기`, () => {
      const pool = load(r);
      expect(pool.length).toBeGreaterThanOrEqual(8);
      const seen = new Set<string>();
      for (const rec of pool) {
        expect([rec.puzzle.w, rec.puzzle.h]).toEqual(SIZES[r]);
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle)!;
        expect(g.tier, rec.id).toBe(r);
        expect(TECH[g.hardest as keyof typeof TECH].level).toBe(level[r]);
        expect(g.hardest).toBe(rec.grade.hardest);
        expect(rec.explanation && rec.explanation.length > 10).toBe(true);
        seen.add(rec.puzzle.clues);
      }
      expect(seen.size).toBe(pool.length);
    }, 120000);
  }
});

describe('슬리더링크 플레이와 힌트', () => {
  it('힌트 3단계만 따라가면 모든 문제가 풀린다', () => {
    for (const r of ROUNDS) {
      for (const rec of load(r)) {
        let st: SlitherState = def.model.init(rec);
        for (let k = 0; k < 2000 && !def.model.check(rec, st).correct; k++) {
          const h = def.hints.next(rec, st);
          expect(h, `${rec.id} 단계 ${k}`).toBeTruthy();
          expect(h!.kind).toBe('deduction');
          expect(h!.level3.text.length).toBeGreaterThan(5);
          const next = def.model.apply(st, h!.level3.apply, rec);
          expect(next).not.toBe(st);
          st = next;
        }
        expect(def.model.check(rec, st).correct, rec.id).toBe(true);
      }
    }
  }, 300000);

  it('틀린 선·틀린 ×는 실수 힌트가 먼저 나오고, 적용하면 지워진다', () => {
    const rec = load(2)[0];
    let st: SlitherState = def.model.init(rec);
    const wrong = [...rec.solution].findIndex((ch) => ch === '0');
    st = def.model.apply(st, { t: 'set', items: [{ e: wrong, v: 1 }] }, rec);
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    st = def.model.apply(st, h.level3.apply, rec);
    expect(st.e[wrong]).toBe(0);
    const line = [...rec.solution].findIndex((ch) => ch === '1');
    st = def.model.apply(st, { t: 'set', items: [{ e: line, v: 2 }] }, rec);
    expect(def.hints.next(rec, st)!.kind).toBe('mistake');
  });

  it('모델은 순수하다: 같은 값은 같은 객체, 원본을 바꾸지 않음, 잘못된 이동 무시', () => {
    const rec = load(1)[0];
    const st = def.model.init(rec);
    const m: SlitherMove = { t: 'set', items: [{ e: 0, v: 1 }] };
    const a = def.model.apply(st, m, rec);
    expect(st.e[0]).toBe(0);
    expect(a.e[0]).toBe(1);
    expect(def.model.apply(a, m, rec)).toBe(a);
    expect(def.model.apply(st, { t: 'set', items: [{ e: 9999, v: 1 }] }, rec)).toBe(st);
    expect(def.model.apply(st, { t: 'set', items: [{ e: 0, v: 7 as never }] }, rec)).toBe(st);
    // ×는 채점에 들어가지 않는다
    const solved = def.model.solved(rec);
    expect(def.model.check(rec, solved).correct).toBe(true);
    const withX = def.model.apply(solved, { t: 'set', items: [{ e: [...rec.solution].indexOf('0'), v: 2 }] }, rec);
    expect(def.model.check(rec, withX).correct).toBe(true);
    expect(def.autoCheck).toBe(true);
  });
});
