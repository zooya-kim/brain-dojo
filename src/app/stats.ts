/** 기록 화면용 집계 (순수 함수). 라운드 결과와 연습 기록을 한 줄로 모아 종류별로 묶는다. */
import type { Round } from '../core/types';
import type { SaveData } from './store/progress';

export interface Attempt {
  type: string;
  category: string;
  round: Round;
  at: number;
  source: 'round' | 'practice';
  elapsedMs: number;
  hints: number;
  wrong: number;
  solved: boolean;
  gaveUp: boolean;
  score: number;
}

/** 힌트 사용 횟수: 1단계를 연 횟수 (한 번 쓸 때 1→2→3 단계로 이어지므로) */
export const hintUses = (levels: number[]) => levels.filter((l) => l === 1).length;

/** 시간 순서대로 모든 풀이. 라운드에서 손대지 않고 끝난 문제(1초 미만, 미완료)는 뺀다. */
export function collectAttempts(data: SaveData): Attempt[] {
  const out: Attempt[] = [];
  for (const r of data.history) {
    for (const p of r.puzzles) {
      if (!p.solved && !p.gaveUp && p.elapsedMs < 1000) continue;
      out.push({
        type: p.type, category: p.category, round: r.round, at: r.finishedAt, source: 'round',
        elapsedMs: p.elapsedMs, hints: hintUses(p.hintLevels), wrong: p.wrong, solved: p.solved, gaveUp: p.gaveUp, score: p.score,
      });
    }
  }
  for (const p of data.practiceLog) {
    out.push({
      type: p.type, category: p.category, round: p.round, at: p.at, source: 'practice',
      elapsedMs: p.elapsedMs, hints: hintUses(p.hintLevels), wrong: p.wrong, solved: p.solved, gaveUp: p.gaveUp, score: p.score,
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

export interface TypeStats {
  type: string;
  category: string;
  count: number;
  solved: number;
  /** 정답 낸 문제만의 평균 시간 */
  avgSolvedMs: number | null;
  avgHints: number;
  avgScore: number;
  /** 최근 5문제 평균 점수 − 그 앞 5문제 평균 점수 (10문제 미만이면 null) */
  scoreTrend: number | null;
  /** 최근 12문제의 힌트 횟수 (오래된 것부터) */
  hintSeries: number[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function statsByType(attempts: Attempt[], round?: Round): TypeStats[] {
  const groups = new Map<string, Attempt[]>();
  for (const a of attempts) {
    if (round && a.round !== round) continue;
    const g = groups.get(a.type);
    if (g) g.push(a);
    else groups.set(a.type, [a]);
  }
  const out: TypeStats[] = [];
  for (const [type, list] of groups) {
    const solved = list.filter((a) => a.solved);
    const last = list.slice(-5);
    const prev = list.slice(-10, -5);
    out.push({
      type,
      category: list[0].category,
      count: list.length,
      solved: solved.length,
      avgSolvedMs: solved.length ? avg(solved.map((a) => a.elapsedMs)) : null,
      avgHints: avg(list.map((a) => a.hints)),
      avgScore: avg(list.map((a) => a.score)),
      scoreTrend: list.length >= 10 ? avg(last.map((a) => a.score)) - avg(prev.map((a) => a.score)) : null,
      hintSeries: list.slice(-12).map((a) => a.hints),
    });
  }
  return out;
}

export interface Overview {
  rounds: number;
  passed: number;
  practice: number;
  totalMs: number;
  solved: number;
  attempts: number;
}

export function overview(data: SaveData, attempts: Attempt[]): Overview {
  return {
    rounds: data.history.length,
    passed: data.history.filter((r) => r.passed).length,
    practice: data.practiceLog.length,
    totalMs: attempts.reduce((s, a) => s + a.elapsedMs, 0),
    solved: attempts.filter((a) => a.solved).length,
    attempts: attempts.length,
  };
}
