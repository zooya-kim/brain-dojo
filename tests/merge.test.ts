import { describe, expect, it } from 'vitest';
import { mergeSaves, sameContent } from '../src/app/store/merge';
import { defaultSave, type PuzzleProgress, type RoundResult, type SaveData } from '../src/app/store/progress';

const prog = (recId: string, o: Partial<PuzzleProgress> = {}): PuzzleProgress => ({
  recId, type: 'arith', category: 'brain', status: 'active', elapsedMs: 0, hintLevels: [], wrong: 0, autoCandidates: false, moves: [], ...o,
});
const result = (round: 1 | 2 | 3 | 4, finishedAt: number, percent: number): RoundResult => ({
  round, finishedAt, percent, grade: percent >= 70 ? 'B' : 'C', passed: percent >= 70, puzzles: [],
});
const save = (o: Partial<SaveData>): SaveData => ({ ...defaultSave(), ...o });

describe('기기·계정 저장본 합치기', () => {
  it('라운드 결과와 연습 기록은 양쪽 모두 남고 시간 순서로 정렬된다', () => {
    const a = save({ savedAt: 10, history: [result(1, 5, 50), result(1, 30, 80)] });
    const b = save({ savedAt: 20, history: [result(1, 5, 50), result(2, 20, 60)] });
    const m = mergeSaves(a, b);
    expect(m.history.map((r) => r.finishedAt)).toEqual([5, 20, 30]);
  });

  it('잠금 해제와 최고 기록은 더 좋은 쪽', () => {
    const a = save({ savedAt: 99, unlocked: 2, best: { 1: { percent: 72, grade: 'B', at: 1 } } });
    const b = save({ savedAt: 1, unlocked: 3, best: { 1: { percent: 91, grade: 'S', at: 2 }, 2: { percent: 75, grade: 'B', at: 3 } } });
    const m = mergeSaves(a, b);
    expect(m.unlocked).toBe(3);
    expect(m.best[1]!.percent).toBe(91);
    expect(m.best[2]!.percent).toBe(75);
  });

  it('설정과 진행 중 라운드는 최근에 바뀐 쪽', () => {
    const ipA = { round: 1 as const, startedAt: 100, current: 0, puzzles: [prog('x')] };
    const ipB = { round: 2 as const, startedAt: 200, current: 0, puzzles: [prog('y')] };
    const a = save({ savedAt: 300, settings: { theme: 'light', sound: false }, inProgress: ipB });
    const b = save({ savedAt: 150, inProgress: ipA });
    const m = mergeSaves(a, b);
    expect(m.settings.theme).toBe('light');
    expect(m.inProgress!.startedAt).toBe(200);
  });

  it('새 기기(빈 저장본)가 더 최근이어도 다른 기기의 진행 중 라운드를 살린다', () => {
    const ip = { round: 1 as const, startedAt: 100, current: 3, puzzles: [prog('x', { elapsedMs: 9000, moves: [1, 2] })] };
    const m = mergeSaves(save({ savedAt: 999 }), save({ savedAt: 200, inProgress: ip }));
    expect(m.inProgress).toEqual(ip);
  });

  it('최신 쪽에서 끝낸 라운드는 되살리지 않는다', () => {
    const ip = { round: 1 as const, startedAt: 100, current: 0, puzzles: [prog('x')] };
    const m = mergeSaves(save({ savedAt: 999, history: [result(1, 500, 40)] }), save({ savedAt: 200, inProgress: ip }));
    expect(m.inProgress).toBeNull();
  });

  it('같은 라운드 진행이면 문제마다 더 진행된 쪽을 고른다', () => {
    const base = { round: 1 as const, startedAt: 100, current: 0 };
    const a = save({ savedAt: 300, inProgress: { ...base, puzzles: [prog('p1', { elapsedMs: 5000 }), prog('p2', { status: 'active', elapsedMs: 9000 })] } });
    const b = save({ savedAt: 200, inProgress: { ...base, puzzles: [prog('p1', { elapsedMs: 8000 }), prog('p2', { status: 'solved', elapsedMs: 4000 })] } });
    const m = mergeSaves(a, b);
    expect(m.inProgress!.puzzles[0].elapsedMs).toBe(8000);
    expect(m.inProgress!.puzzles[1].status).toBe('solved');
  });

  it('푼 문제 목록은 종류별 합집합', () => {
    const m = mergeSaves(save({ savedAt: 2, played: { arith: ['a', 'b'] } }), save({ savedAt: 1, played: { arith: ['b', 'c'], lights: ['l'] } }));
    expect(new Set(m.played.arith)).toEqual(new Set(['a', 'b', 'c']));
    expect(m.played.lights).toEqual(['l']);
  });

  it('같은 것끼리 합치면 내용이 그대로', () => {
    const a = save({ savedAt: 5, history: [result(1, 1, 90)], unlocked: 2 });
    expect(sameContent(mergeSaves(a, a), a)).toBe(true);
    expect(sameContent(mergeSaves(a, defaultSave()), a)).toBe(true);
  });
});
