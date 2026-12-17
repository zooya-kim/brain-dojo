import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord } from '../src/core/types';
import { freshProgress, pickPractice, startPractice, updatePractice } from '../src/app/practiceActions';
import { collectAttempts, hintUses, overview, statsByType } from '../src/app/stats';
import { defaultSave, PRACTICE_LOG_MAX, type PracticeEntry, type RoundResult, type SaveData } from '../src/app/store/progress';

const rec = (id: string): PuzzleRecord =>
  ({ id, type: 'arith', round: 1, puzzle: {}, solution: {}, grade: { tier: 1, score: 1, hardest: 'x', counts: {} } }) as unknown as PuzzleRecord;
const pool = ['a', 'b', 'c'].map(rec);

describe('연습 모드', () => {
  it('최근에 푼 문제를 피하고, 다 풀면 이 난이도 기록만 비운다', () => {
    const rng = createRng(1);
    const r1 = pickPractice(pool, { arith: ['a', 'b', 'z-other-round'] }, 'arith', rng);
    expect(r1.rec!.id).toBe('c');
    const r2 = pickPractice(pool, r1.played, 'arith', rng, 'c');
    expect(r2.rec!.id).not.toBe('c');
    expect(r2.played.arith).toContain('z-other-round'); // 다른 라운드 기록은 남음
    expect(r2.played.arith.filter((id) => id !== 'z-other-round')).toEqual([r2.rec!.id]);
  });

  it('빈 풀이면 아무것도 바꾸지 않는다', () => {
    const d = defaultSave();
    expect(startPractice(d, 'brain', 1, [], 'arith', createRng(2))).toBe(d);
  });

  it('정답/포기로 바뀌는 순간 한 번만 기록하고, 라운드 진행·잠금은 건드리지 않는다', () => {
    let d: SaveData = startPractice({ ...defaultSave(), unlocked: 2 }, 'brain', 2, pool, 'arith', createRng(3));
    const p = d.practice!.puzzle;
    d = updatePractice(d, { ...p, moves: [1], elapsedMs: 30_000 });
    expect(d.practiceLog).toHaveLength(0);
    d = updatePractice(d, { ...d.practice!.puzzle, status: 'solved', hintLevels: [1, 2] }, 123);
    expect(d.practiceLog).toHaveLength(1);
    expect(d.practiceLog[0]).toMatchObject({ type: 'arith', round: 2, solved: true, at: 123 });
    expect(d.practiceLog[0].score).toBeLessThan(100); // 힌트 감점
    d = updatePractice(d, { ...d.practice!.puzzle, moves: [1, 2] });
    expect(d.practiceLog).toHaveLength(1);
    expect(d.unlocked).toBe(2);
    expect(d.inProgress).toBeNull();
    expect(d.history).toHaveLength(0);
  });

  it('다른 문제의 진행은 무시한다', () => {
    const d = startPractice(defaultSave(), 'brain', 1, pool, 'arith', createRng(4));
    const other = freshProgress(rec('zz'), 'brain');
    expect(updatePractice(d, { ...other, status: 'solved' })).toBe(d);
  });

  it('연습 기록은 최대 개수까지만 남긴다', () => {
    let d: SaveData = { ...defaultSave(), practiceLog: Array.from({ length: PRACTICE_LOG_MAX }, () => entry({})) };
    d = startPractice(d, 'brain', 1, pool, 'arith', createRng(5));
    d = updatePractice(d, { ...d.practice!.puzzle, status: 'gaveup' });
    expect(d.practiceLog).toHaveLength(PRACTICE_LOG_MAX);
    expect(d.practiceLog.at(-1)!.gaveUp).toBe(true);
  });
});

function entry(o: Partial<PracticeEntry>): PracticeEntry {
  return {
    type: 'arith', category: 'brain', recId: 'a', round: 1, at: 0, elapsedMs: 60_000, hintLevels: [], wrong: 0,
    solved: true, gaveUp: false, autoCandidates: false, score: 100, ...o,
  };
}

describe('기록 집계', () => {
  const roundRes: RoundResult = {
    round: 1, finishedAt: 50, percent: 60, grade: 'C', passed: false,
    puzzles: [
      { type: 'sudoku', category: 'sudoku', recId: 's', elapsedMs: 120_000, hintLevels: [1, 2, 1], wrong: 1, solved: true, gaveUp: false, autoCandidates: false, score: 80 },
      { type: 'arith', category: 'brain', recId: 'q', elapsedMs: 0, hintLevels: [], wrong: 0, solved: false, gaveUp: false, autoCandidates: false, score: 0 },
      { type: 'arith', category: 'brain', recId: 'r', elapsedMs: 40_000, hintLevels: [], wrong: 0, solved: false, gaveUp: true, autoCandidates: false, score: 0 },
    ],
  };

  it('힌트 횟수는 1단계를 연 횟수', () => {
    expect(hintUses([1, 2, 3, 1])).toBe(2);
  });

  it('라운드와 연습을 시간 순서로 모으고, 손대지 않은 문제는 뺀다', () => {
    const d: SaveData = { ...defaultSave(), history: [roundRes], practiceLog: [entry({ at: 10 }), entry({ at: 99, round: 2 })] };
    const a = collectAttempts(d);
    expect(a.map((x) => x.at)).toEqual([10, 50, 50, 99]);
    expect(a.filter((x) => x.source === 'round')).toHaveLength(2);
    const ov = overview(d, a);
    expect(ov).toMatchObject({ rounds: 1, passed: 0, practice: 2, attempts: 4, solved: 3 });
  });

  it('종류별 평균: 시간은 정답만, 난이도 거르기', () => {
    const d: SaveData = { ...defaultSave(), history: [roundRes], practiceLog: [entry({ at: 10, elapsedMs: 20_000 }), entry({ at: 99, round: 2, elapsedMs: 100_000 })] };
    const all = statsByType(collectAttempts(d));
    const ar = all.find((s) => s.type === 'arith')!;
    expect(ar.count).toBe(3);
    expect(ar.solved).toBe(2);
    expect(ar.avgSolvedMs).toBe(60_000);
    const sd = all.find((s) => s.type === 'sudoku')!;
    expect(sd.avgHints).toBe(2);
    const r2 = statsByType(collectAttempts(d), 2);
    expect(r2.map((s) => s.type)).toEqual(['arith']);
    expect(r2[0].count).toBe(1);
  });

  it('추이: 10문제 이상일 때 최근 5문제 − 그 앞 5문제 평균 점수', () => {
    const log = Array.from({ length: 10 }, (_, i) => entry({ at: i, score: i < 5 ? 60 : 90, hintLevels: i < 5 ? [1, 1] : [] }));
    const s = statsByType(collectAttempts({ ...defaultSave(), practiceLog: log }))[0];
    expect(s.scoreTrend).toBe(30);
    expect(s.hintSeries).toEqual([2, 2, 2, 2, 2, 0, 0, 0, 0, 0]);
    const few = statsByType(collectAttempts({ ...defaultSave(), practiceLog: log.slice(0, 9) }))[0];
    expect(few.scoreTrend).toBeNull();
  });

  it('예전 저장본(연습 필드 없음)도 읽힌다', async () => {
    const { loadSave, STORAGE_KEY } = await import('../src/app/store/progress');
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
    };
    const old = { ...defaultSave() } as Partial<SaveData>;
    delete old.practice;
    delete old.practiceLog;
    store.set(STORAGE_KEY, JSON.stringify(old));
    const d = loadSave();
    expect(d.practice).toBeNull();
    expect(d.practiceLog).toEqual([]);
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });
});
