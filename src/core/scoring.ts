import type { GameConfig } from './config';

export type LetterGrade = 'S' | 'A' | 'B' | 'C';

export interface PuzzleOutcome {
  solved: boolean;
  gaveUp: boolean;
  elapsedMs: number;
  targetMs: number;
  /** 공개한 힌트 단계 목록 (1|2|3) */
  hintLevels: number[];
  wrong: number;
}

export interface ScoreBreakdown {
  score: number;
  timePenalty: number;
  hintPenalty: number;
  wrongPenalty: number;
}

/** 문제 하나 점수 (0~100) */
export function scorePuzzle(o: PuzzleOutcome, cfg: GameConfig): ScoreBreakdown {
  const p = cfg.penalties;
  if (!o.solved || o.gaveUp) return { score: 0, timePenalty: 0, hintPenalty: 0, wrongPenalty: 0 };
  let timePenalty = 0;
  if (o.elapsedMs > o.targetMs) {
    const over = (o.elapsedMs - o.targetMs) / (o.targetMs * (p.timeFullAtFactor - 1));
    timePenalty = Math.min(p.timeMax, Math.round(over * p.timeMax));
  }
  const hintRaw = o.hintLevels.reduce((s, l) => s + (p.hintLevels[l - 1] ?? 0), 0);
  const hintPenalty = Math.min(p.hintCap, hintRaw);
  const wrongPenalty = Math.min(p.wrongCap, o.wrong * p.wrong);
  const score = Math.max(0, 100 - timePenalty - hintPenalty - wrongPenalty);
  return { score, timePenalty, hintPenalty, wrongPenalty };
}

/** 라운드 점수 (0~100, 문제 점수 평균) */
export function roundPercent(scores: number[]): number {
  if (scores.length === 0) return 0;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}

export function letterGrade(percent: number, cfg: GameConfig): LetterGrade {
  const c = cfg.gradeCutoffs;
  if (percent >= c.S) return 'S';
  if (percent >= c.A) return 'A';
  if (percent >= c.B) return 'B';
  return 'C';
}

export function passed(percent: number, cfg: GameConfig): boolean {
  return percent >= cfg.passThreshold * 100;
}
