import { afterEach, describe, expect, it } from 'vitest';
import { config } from '../src/core/config';
import { createRng } from '../src/core/rng';
import { letterGrade, passed, roundPercent, scorePuzzle } from '../src/core/scoring';
import type { PuzzleRecord } from '../src/core/types';
import { buildRound, type TypeSource } from '../src/app/roundBuilder';
import { finishRound } from '../src/app/roundActions';
import { defaultSave, loadSave, persist, STORAGE_KEY, type PuzzleProgress, type SaveData } from '../src/app/store/progress';
import { _resetMemory, storageHealthy } from '../src/app/store/storage';

const g = globalThis as { localStorage?: unknown };
afterEach(() => {
  delete g.localStorage;
  _resetMemory();
});

describe('점수', () => {
  const base = { solved: true, gaveUp: false, elapsedMs: 10 * 60000, targetMs: 15 * 60000, hintLevels: [], wrong: 0 };
  it('목표 시간 안에 힌트·오답 없이 풀면 100점', () => {
    expect(scorePuzzle(base, config).score).toBe(100);
  });
  it('시간 감점은 목표의 2배에서 최대', () => {
    expect(scorePuzzle({ ...base, elapsedMs: 30 * 60000 }, config).timePenalty).toBe(config.penalties.timeMax);
    expect(scorePuzzle({ ...base, elapsedMs: 99 * 60000 }, config).timePenalty).toBe(config.penalties.timeMax);
    const half = scorePuzzle({ ...base, elapsedMs: 22.5 * 60000 }, config).timePenalty;
    expect(half).toBe(Math.round(config.penalties.timeMax / 2));
  });
  it('힌트·오답 감점과 상한', () => {
    const r = scorePuzzle({ ...base, hintLevels: [1, 2, 3], wrong: 2 }, config);
    expect(r.hintPenalty).toBe(config.penalties.hintLevels.reduce((a, b) => a + b, 0));
    expect(r.wrongPenalty).toBe(2 * config.penalties.wrong);
    const capped = scorePuzzle({ ...base, hintLevels: Array(30).fill(3), wrong: 99 }, config);
    expect(capped.hintPenalty).toBe(config.penalties.hintCap);
    expect(capped.wrongPenalty).toBe(config.penalties.wrongCap);
  });
  it('포기·미완료는 0점, 등급·통과 경계', () => {
    expect(scorePuzzle({ ...base, gaveUp: true }, config).score).toBe(0);
    expect(scorePuzzle({ ...base, solved: false }, config).score).toBe(0);
    expect(roundPercent([100, 50])).toBe(75);
    expect(letterGrade(90, config)).toBe('S');
    expect(letterGrade(89, config)).toBe('A');
    expect(letterGrade(70, config)).toBe('B');
    expect(letterGrade(69, config)).toBe('C');
    expect(passed(70, config)).toBe(true);
    expect(passed(69, config)).toBe(false);
  });
});

describe('저장', () => {
  it('localStorage 가 없어도 메모리로 이어 간다', () => {
    const d = { ...defaultSave(), unlocked: 3 as const };
    expect(persist(d)).toBe(false);
    expect(storageHealthy()).toBe(false);
    expect(loadSave().unlocked).toBe(3);
  });
  it('쓰기에서 예외(용량 초과)가 나도 게임은 계속된다', () => {
    const store = new Map<string, string>();
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: () => { throw new Error('QuotaExceededError'); },
    };
    expect(() => persist(defaultSave())).not.toThrow();
    expect(storageHealthy()).toBe(false);
    expect(loadSave().version).toBe(1);
  });
  it('정상 저장 후 다시 읽기, 깨진 저장본은 기본값', () => {
    const store = new Map<string, string>();
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    const d: SaveData = { ...defaultSave(), unlocked: 2 };
    expect(persist(d)).toBe(true);
    expect(storageHealthy()).toBe(true);
    expect(loadSave().unlocked).toBe(2);
    store.set(STORAGE_KEY, '{not json');
    expect(loadSave()).toEqual(defaultSave());
  });
});

const fakePool = (type: string, n: number): PuzzleRecord[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${type}-${i}`, type, round: 1, puzzle: {}, solution: '', grade: { tier: 1, hardest: '', techniqueCounts: {}, score: 0 } }) as PuzzleRecord);

describe('라운드 구성', () => {
  const sources: TypeSource[] = [
    { type: 'sudoku', category: 'sudoku', pool: fakePool('sudoku', 3) },
    { type: 'nonogram', category: 'nonogram', pool: fakePool('nonogram', 3) },
  ];
  it('설정한 개수만큼, 겹치지 않게 고른다', () => {
    const { puzzles } = buildRound(config, 1, sources, {}, createRng(1));
    expect(puzzles.filter((p) => p.type === 'sudoku')).toHaveLength(config.composition.sudoku);
    expect(puzzles.filter((p) => p.type === 'nonogram')).toHaveLength(config.composition.nonogram);
    expect(new Set(puzzles.map((p) => p.recId)).size).toBe(puzzles.length);
  });
  it('최근에 푼 문제를 피하고, 다 쓰면 다시 돌린다', () => {
    let played: Record<string, string[]> = {};
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = buildRound(config, 1, sources, played, createRng(i));
      played = r.played;
      seen.push(...r.puzzles.filter((p) => p.type === 'sudoku').map((p) => p.recId));
    }
    // 3문제 풀에서 2개씩: 처음 두 라운드에 3문제를 모두 한 번씩 본다
    expect(new Set(seen.slice(0, 3)).size).toBe(3);
    expect(seen).toHaveLength(6);
  });
  it('스도쿠는 첫 문제가 늘 클래식이고, 둘째는 클래식 또는 변형', () => {
    const withV: TypeSource[] = [...sources, { type: 'sudokuv', category: 'sudoku', pool: fakePool('sudokuv', 3) }];
    let variants = 0;
    for (let i = 0; i < 200; i++) {
      const sdk = buildRound(config, 3, withV, {}, createRng(i)).puzzles.filter((p) => p.category === 'sudoku');
      expect(sdk).toHaveLength(config.composition.sudoku);
      expect(sdk[0].type).toBe('sudoku');
      if (sdk[1].type === 'sudokuv') variants++;
    }
    // sudokuVariantChance(기본 0.5) 근처
    expect(variants / 200).toBeGreaterThan(config.sudokuVariantChance - 0.15);
    expect(variants / 200).toBeLessThan(config.sudokuVariantChance + 0.15);
  });
});

describe('라운드 끝내기', () => {
  const prog = (status: PuzzleProgress['status'], ms = 60000): PuzzleProgress => ({
    recId: Math.random().toString(36), type: 'sudoku', category: 'sudoku', status, elapsedMs: ms,
    hintLevels: [], wrong: 0, autoCandidates: false, moves: [],
  });
  it('통과하면 다음 라운드가 열리고 최고 기록이 남는다', () => {
    const d: SaveData = { ...defaultSave(), inProgress: { round: 1, startedAt: 0, current: 0, puzzles: [prog('solved'), prog('solved'), prog('solved'), prog('gaveup')] } };
    const { data, index } = finishRound(d);
    expect(data.inProgress).toBeNull();
    expect(data.history[index].percent).toBe(75);
    expect(data.history[index].passed).toBe(true);
    expect(data.unlocked).toBe(2);
    expect(data.best[1]?.percent).toBe(75);
  });
  it('통과하지 못하면 잠금은 그대로', () => {
    const d: SaveData = { ...defaultSave(), inProgress: { round: 1, startedAt: 0, current: 0, puzzles: [prog('solved'), prog('gaveup'), prog('active')] } };
    const { data } = finishRound(d);
    expect(data.unlocked).toBe(1);
    expect(data.history[0].grade).toBe('C');
  });
});
