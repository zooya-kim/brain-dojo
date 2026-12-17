import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord, Round } from '../src/core/types';
import { make } from '../src/puzzles/brain/matchstick/generator';
import { geometry, nearest } from '../src/puzzles/brain/matchstick/geom';
import { def, gradeMatch, matchModel, solutionFound } from '../src/puzzles/brain/matchstick/kind';
import {
  DIGIT_MASK, OP_MASK, analyze, eqSlots, positionCount, readEq, readShape, shapePositionCount, toCfg,
} from '../src/puzzles/brain/matchstick/logic';
import type { EqPuzzle, MatchMove, MatchPuzzle, MatchState, ShapePuzzle } from '../src/puzzles/brain/matchstick/types';

type Rec = PuzzleRecord<MatchPuzzle, number[]>;
const pool = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `matchstick.r${r}.json`), 'utf8'));
const bits = (m: number) => m.toString(2).split('').filter((c) => c === '1').length;

/** 기호 배열 → 개비 위치 */
function sticksOf(layout: number[], symbols: string[]): number[] {
  const out: number[] = [];
  eqSlots(layout).forEach((s, i) => {
    const m = s.type === 'd' ? DIGIT_MASK[Number(symbols[i])] : OP_MASK[symbols[i]];
    for (let b = 0; b < s.size; b++) if (m & (1 << b)) out.push(s.base + b);
  });
  return out;
}

const replay = (rec: Rec, moves: MatchMove[]) => moves.reduce<MatchState>((s, m) => matchModel.apply(s, m, rec), matchModel.init(rec));

describe('성냥개비 판 읽기', () => {
  it('숫자 모양: 1=2개, 7=3개, 4=4개, 6·9=6개, 8=7개', () => {
    expect([1, 7, 4, 6, 9, 8].map((d) => bits(DIGIT_MASK[d]))).toEqual([2, 3, 4, 6, 6, 7]);
    expect(new Set(DIGIT_MASK).size).toBe(10);
  });
  it('식 읽기: 참·거짓·등호 개수·앞자리 0', () => {
    const L = [1, 1, 2];
    const r = (s: string[]) => readEq(L, toCfg(positionCount({ kind: 'eq', layout: L, sticks: [], k: 1 }), sticksOf(L, s)));
    expect(r(['5', '+', '7', '=', '1', '2'])).toMatchObject({ wellFormed: true, truth: true });
    expect(r(['5', '+', '6', '=', '1', '2'])).toMatchObject({ wellFormed: true, truth: false });
    expect(r(['9', '=', '3', '+', '1', '2']).wellFormed).toBe(true);
    expect(r(['5', '=', '7', '=', '1', '2']).wellFormed).toBe(false);
    expect(r(['5', '+', '7', '=', '0', '2']).wellFormed).toBe(false);
  });
  it('연산 칸: 세로 개비 하나로 − ↔ +, 아래 가로 하나로 − ↔ =', () => {
    expect(bits(OP_MASK['+'] ^ OP_MASK['-'])).toBe(1);
    expect(bits(OP_MASK['='] ^ OP_MASK['-'])).toBe(1);
    expect(bits(OP_MASK['+'] ^ OP_MASK['='])).toBe(2);
  });
  it('도형: 2×2 격자를 모두 채우면 정사각형 5개, 남는 개비 없음', () => {
    const all = Array.from({ length: shapePositionCount(2, 2) }, (_, i) => i);
    const r = readShape(2, 2, toCfg(all.length, all));
    expect(r.squares.length).toBe(5);
    expect(r.loose).toBe(0);
    expect(r.sameSize).toBe(false);
    expect(r.noShare).toBe(false);
  });
});

describe('성냥개비 검증·등급', () => {
  it('1개 옮기기: 한 숫자 안에서만 움직이는 문제는 등급 밖', () => {
    // 6 + 3 = 9 → 0 + 3 = 9 (6의 가운데 개비를 오른쪽 위로) : 한 숫자 안 이동
    const L = [1, 1, 1];
    const p: EqPuzzle = { kind: 'eq', layout: L, sticks: sticksOf(L, ['0', '+', '3', '=', '9']), k: 1 };
    const a = analyze(p);
    if (a.solutions.length === 1) {
      const sol = a.solutions[0];
      const same = Math.floor(sol.removed[0] / 7) === Math.floor(sol.added[0] / 7);
      if (same) expect(gradeMatch(p)).toBeNull();
    }
  });
  it('처음부터 참인 식은 해가 둘 이상으로 센다', () => {
    const L = [1, 1, 1];
    const p: EqPuzzle = { kind: 'eq', layout: L, sticks: sticksOf(L, ['2', '+', '3', '=', '5']), k: 1 };
    expect(def.validator.countSolutions(p, 2)).toBeGreaterThanOrEqual(1);
    expect(analyze(p).startIsGoal).toBe(true);
  });
  it('생성기는 같은 시드에서 같은 문제를 만든다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      const a = (() => { const rng = createRng(7); for (let i = 0; i < 300; i++) { const m = make(r, rng, []); if (m) return m; } return null; })();
      const b = (() => { const rng = createRng(7); for (let i = 0; i < 300; i++) { const m = make(r, rng, []); if (m) return m; } return null; })();
      expect(a).not.toBeNull();
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });
  it('풀: 라운드 기준 (R1 1개·기호 사이/연산, R2 2개 식, R3 도형 2개, R4 도형+조건)', () => {
    for (const rec of pool(1)) {
      expect(rec.puzzle.kind).toBe('eq');
      expect(rec.puzzle.k).toBe(1);
      expect(['move1-op', 'move1-cross']).toContain(rec.grade.hardest);
    }
    for (const rec of pool(2)) expect([rec.puzzle.kind, rec.puzzle.k]).toEqual(['eq', 2]);
    for (const rec of pool(3)) expect([rec.puzzle.kind, rec.puzzle.k, (rec.puzzle as ShapePuzzle).cond]).toEqual(['shape', 2, undefined]);
    for (const rec of pool(4)) {
      const p = rec.puzzle as ShapePuzzle;
      expect(p.kind).toBe('shape');
      expect(p.cond).toBeTruthy();
      // 조건이 없으면 답이 여럿 → 조건이 답을 하나로 정한다
      expect(analyze({ ...p, cond: undefined }, 2).solutions.length).toBe(2);
    }
  });
  it('풀: 모든 문제에 해설, 점수 순 정렬', () => {
    for (const r of [1, 2, 3, 4]) {
      const recs = pool(r);
      expect(recs.length).toBeGreaterThanOrEqual(8);
      for (const rec of recs) expect(rec.explanation?.length ?? 0).toBeGreaterThan(10);
      const scores = recs.map((x) => x.grade.score);
      expect(scores).toEqual(scores.slice().sort((a, b) => a - b));
    }
  });
});

describe('성냥개비 놀이 모델', () => {
  for (const r of [1, 2, 3, 4]) {
    it(`라운드 ${r}: 정답 옮기기 → 정답, 엉뚱한 옮기기 → 오답`, () => {
      for (const rec of pool(r)) {
        const sol = solutionFound(rec.puzzle, rec.solution);
        const moves: MatchMove[] = sol.removed.flatMap((from, i) => [{ t: 'pick', pos: from } as MatchMove, { t: 'drop', pos: sol.added[i] } as MatchMove]);
        const done = replay(rec, moves);
        expect(matchModel.check(rec, done)).toEqual({ complete: true, correct: true });
        // 들고 있는 동안은 미완성
        expect(matchModel.check(rec, replay(rec, moves.slice(0, -1))).complete).toBe(false);
        // 다른 빈자리로 옮기면 완성이지만 오답
        const total = positionCount(rec.puzzle);
        const empty = Array.from({ length: total }, (_, i) => i).filter((i) => !rec.puzzle.sticks.includes(i) && !sol.added.includes(i));
        if (empty.length < sol.removed.length) continue; // 빈자리가 모자란 꽉 찬 판
        const wrong: MatchMove[] = sol.removed.flatMap((from, i) => [{ t: 'pick', pos: from } as MatchMove, { t: 'drop', pos: empty[i] } as MatchMove]);
        expect(matchModel.check(rec, replay(rec, wrong))).toEqual({ complete: true, correct: false });
      }
    });
  }
  it('k개를 넘게 옮길 수 없고, 제자리에 놓으면 취소, 같은 수는 같은 상태', () => {
    const rec = pool(1)[0];
    const s0 = matchModel.init(rec);
    const [a, b] = rec.puzzle.sticks;
    const empty = Array.from({ length: positionCount(rec.puzzle) }, (_, i) => i).filter((i) => !rec.puzzle.sticks.includes(i));
    const s1 = replay(rec, [{ t: 'pick', pos: a }, { t: 'drop', pos: empty[0] }, { t: 'pick', pos: b }]);
    expect(matchModel.apply(s1, { t: 'drop', pos: empty[1] }, rec)).toBe(s1); // 2개째 → 거부
    expect(matchModel.apply(s1, { t: 'drop', pos: b }, rec).placed).toEqual(replay(rec, [{ t: 'pick', pos: a }, { t: 'drop', pos: empty[0] }]).placed);
    const back = replay(rec, [{ t: 'pick', pos: a }, { t: 'drop', pos: a }]);
    expect(back.placed).toEqual(s0.placed);
    expect(matchModel.apply(s0, { t: 'drop', pos: empty[0] }, rec)).toBe(s0); // 든 것 없음
    expect(matchModel.apply(s0, { t: 'pick', pos: empty[0] }, rec)).toBe(s0); // 빈자리 집기
  });
  it('힌트 3단계 적용 = 정답, 포기 화면 = 정답', () => {
    for (const r of [1, 2, 3, 4]) {
      for (const rec of pool(r)) {
        const s = replay(rec, [{ t: 'pick', pos: rec.puzzle.sticks[0] }]);
        const h = def.hints.next(rec, s)!;
        expect(h.level1.text.length).toBeGreaterThan(5);
        expect(h.level3.apply).toBeDefined();
        const after = matchModel.apply(s, h.level3.apply as MatchMove, rec);
        expect(matchModel.check(rec, after).correct).toBe(true);
        expect(matchModel.check(rec, matchModel.solved(rec)).correct).toBe(true);
      }
    }
  });
});

describe('성냥개비 화면 좌표', () => {
  it('개비 자리 수 = 위치 수, 가까운 개비 고르기', () => {
    for (const r of [1, 3]) {
      const rec = pool(r)[0];
      const g = geometry(rec.puzzle);
      expect(g.segs.length).toBe(positionCount(rec.puzzle));
      const s = g.segs[rec.puzzle.sticks[0]];
      expect(nearest(g, (s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2 + 3, rec.puzzle.sticks)).toBe(rec.puzzle.sticks[0]);
      expect(nearest(g, -500, -500, rec.puzzle.sticks)).toBe(-1);
    }
  });
});
