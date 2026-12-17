import { describe, expect, it } from 'vitest';
import type { PuzzleRecord, Round } from '../src/core/types';
import { def } from '../src/puzzles/brain/balance/kind';
import { determined, initKnow, knowFromHistory, minWeighings } from '../src/puzzles/brain/balance/logic';
import type { BalanceMove, BalancePuzzle, BalanceSolution, BalanceState } from '../src/puzzles/brain/balance/types';
import r1 from '../src/data/balance.r1.json';
import r2 from '../src/data/balance.r2.json';
import r3 from '../src/data/balance.r3.json';
import r4 from '../src/data/balance.r4.json';

type Rec = PuzzleRecord<BalancePuzzle, BalanceSolution>;
const POOLS: Record<Round, Rec[]> = { 1: r1 as unknown as Rec[], 2: r2 as unknown as Rec[], 3: r3 as unknown as Rec[], 4: r4 as unknown as Rec[] };
const P = (n: number, refs: number, fake: BalancePuzzle['fake'], nd: boolean, fakes: 1 | 2 = 1): BalancePuzzle =>
  ({ n, refs, fake, fakes, needDirection: nd, weighings: 0 });

describe('저울 탐색: 알려진 최소 횟수', () => {
  const cases: [BalancePuzzle, number][] = [
    [P(9, 0, 'heavy', false), 2], [P(10, 0, 'heavy', false), 3],
    [P(12, 0, 'unknown', true), 3], [P(13, 0, 'unknown', true), 4], [P(13, 0, 'unknown', false), 3],
    [P(13, 1, 'unknown', true), 3], [P(14, 1, 'unknown', false), 3], [P(15, 1, 'unknown', false), 4],
    [P(39, 0, 'unknown', true), 4], [P(40, 0, 'unknown', true), 5], [P(40, 1, 'unknown', true), 4],
    [P(7, 0, 'heavy', false, 2), 3], [P(8, 0, 'heavy', false, 2), 4],
  ];
  for (const [p, want] of cases) {
    it(`${p.n}개 기준${p.refs} ${p.fake}${p.fakes === 2 ? ' 가짜2' : ''}${p.needDirection ? ' 방향까지' : ''} → ${want}번`, () => {
      expect(minWeighings(p)).toBe(want);
    });
  }
});

const play = (rec: Rec, moves: BalanceMove[]) => moves.reduce<BalanceState>((s, m) => def.model.apply(s, m, rec), def.model.init(rec));

describe('저울 플레이', () => {
  it('힌트만 따라가면 제한 안에 확정하고 정답', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      for (const rec of POOLS[r]) {
        let st = def.model.init(rec);
        for (let k = 0; k < 8 && !def.model.check(rec, st).correct; k++) {
          const h = def.hints.next(rec, st)!;
          expect(h.kind).toBe('deduction');
          st = def.model.apply(st, h.level3.apply!, rec);
        }
        expect(def.model.check(rec, st).correct, rec.id).toBe(true);
        expect(st.history.length).toBeLessThanOrEqual(rec.puzzle.weighings);
      }
    }
  });
  it('심술궂은 저울: 확정 전에 찍으면 오답', () => {
    const rec = POOLS[3].find((x) => x.puzzle.n === 12)!;
    // 첫 저울질 직후 아무 동전이나 고르면 아직 확정이 아니므로 틀림
    const st = play(rec, [{ t: 'weighSet', left: [0, 1, 2, 3], right: [4, 5, 6, 7] }, { t: 'pick', i: 0 }, { t: 'dir', d: 'heavy' }]);
    const c = def.model.check(rec, st);
    expect(c.complete).toBe(true);
    expect(c.correct).toBe(false);
  });
  it('나쁜 첫 저울질(1 대 1)이면 힌트가 되돌리기를 권한다', () => {
    const rec = POOLS[3].find((x) => x.puzzle.n === 12)!;
    const st = play(rec, [{ t: 'weighSet', left: [0], right: [1] }]);
    expect(st.history[0].result).toBe('E'); // 남는 10개 × 2 = 20 > 9 → 저울은 평형을 보여 준다
    const h = def.hints.next(rec, st)!;
    expect(h.kind).toBe('mistake');
    expect(h.level3.apply).toEqual({ t: 'rewind', to: 0 });
  });
  it('양쪽 개수가 다르면 달 수 없고, 제한을 넘겨 달 수 없다', () => {
    const rec = POOLS[1][0];
    let st = play(rec, [{ t: 'cycle', i: 0 }, { t: 'cycle', i: 1 }, { t: 'cycle', i: 1 }, { t: 'cycle', i: 2 }]);
    expect(st.pans.slice(0, 3)).toEqual([1, 2, 1]);
    expect(def.model.apply(st, { t: 'weigh' }, rec)).toBe(st);
    st = play(rec, [{ t: 'weighSet', left: [0], right: [1] }, { t: 'weighSet', left: [0], right: [2] }]);
    expect(def.model.apply(st, { t: 'weighSet', left: [0], right: [3] }, rec)).toBe(st);
  });
  it('저장된 풀이를 다시 하면 확정되고 포기 상태는 정답', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      for (const rec of POOLS[r]) {
        const st = def.model.solved(rec);
        expect(determined(rec.puzzle, knowFromHistory(rec.puzzle, st.history))).not.toBeNull();
        expect(def.model.check(rec, st).correct).toBe(true);
      }
    }
  });
  it('라운드 구성: R1 방향 앎, R2·R3 방향 모름, R4 13개 이상 또는 가짜 2개', () => {
    expect(POOLS[1].every((x) => x.puzzle.fake !== 'unknown' && x.puzzle.weighings === 2)).toBe(true);
    expect(POOLS[2].every((x) => x.puzzle.fake === 'unknown' && x.puzzle.n <= 6)).toBe(true);
    expect(POOLS[3].every((x) => x.puzzle.fake === 'unknown' && x.puzzle.n >= 7 && x.puzzle.weighings === 3)).toBe(true);
    expect(POOLS[4].every((x) => x.puzzle.fakes === 2 || x.puzzle.n >= 13)).toBe(true);
    expect(POOLS[4].some((x) => x.puzzle.fakes === 2)).toBe(true);
    expect(initKnow(POOLS[4][0].puzzle)).toBeTruthy();
    expect(def.autoCheck).toBe(false);
  });
});
