import { config, targetMs } from '../core/config';
import { randomRng } from '../core/rng';
import { letterGrade, passed, roundPercent, scorePuzzle } from '../core/scoring';
import type { Category, Round } from '../core/types';
import { KINDS } from '../puzzles/registry';
import { loadPool } from './pools';
import { buildRound, type TypeSource } from './roundBuilder';
import type { PuzzleProgress, PuzzleResult, RoundResult, SaveData } from './store/progress';

export async function prepareRound(data: SaveData, round: Round): Promise<SaveData> {
  const sources: TypeSource[] = [];
  for (const k of KINDS) sources.push({ type: k.type, category: k.category, pool: await loadPool(k.type, round) });
  const { puzzles, played } = buildRound(config, round, sources, data.played, randomRng());
  return {
    ...data,
    played,
    inProgress: { round, startedAt: Date.now(), current: 0, puzzles },
  };
}

export function puzzleScore(p: PuzzleProgress, round: Round) {
  return scorePuzzle(
    {
      solved: p.status === 'solved',
      gaveUp: p.status === 'gaveup',
      elapsedMs: p.elapsedMs,
      targetMs: targetMs(p.category as Category, round),
      hintLevels: p.hintLevels,
      wrong: p.wrong,
    },
    config,
  );
}

/** 라운드를 끝내고 결과를 기록. 반환값: 새 저장 데이터와 결과 인덱스 */
export function finishRound(data: SaveData): { data: SaveData; index: number } {
  const ip = data.inProgress;
  if (!ip) return { data, index: -1 };
  const puzzles: PuzzleResult[] = ip.puzzles.map((p) => ({
    type: p.type,
    category: p.category,
    recId: p.recId,
    elapsedMs: p.elapsedMs,
    hintLevels: p.hintLevels,
    wrong: p.wrong,
    solved: p.status === 'solved',
    gaveUp: p.status === 'gaveup',
    autoCandidates: p.autoCandidates,
    score: puzzleScore(p, ip.round).score,
  }));
  const percent = roundPercent(puzzles.map((p) => p.score));
  const grade = letterGrade(percent, config);
  const ok = passed(percent, config);
  const result: RoundResult = { round: ip.round, finishedAt: Date.now(), percent, grade, passed: ok, puzzles };
  const prevBest = data.best[ip.round];
  const best = !prevBest || percent > prevBest.percent
    ? { ...data.best, [ip.round]: { percent, grade, at: result.finishedAt } }
    : data.best;
  const unlocked = (ok && ip.round < 4 && data.unlocked <= ip.round ? ip.round + 1 : data.unlocked) as Round;
  const history = [...data.history, result];
  return { data: { ...data, history, best, unlocked, inProgress: null }, index: history.length - 1 };
}
