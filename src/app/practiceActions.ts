/** 연습 모드: 종류·난이도를 골라 한 문제씩. 라운드 점수·잠금에는 영향 없음, 기록 화면에는 들어감. */
import type { Rng } from '../core/rng';
import type { PuzzleRecord, Round } from '../core/types';
import { puzzleScore } from './roundActions';
import { PRACTICE_LOG_MAX, type PracticeEntry, type PuzzleProgress, type SaveData } from './store/progress';

/** 최근에 풀지 않은 문제 하나를 고른다. 다 풀었으면 이 난이도 기록만 비우고 다시. */
export function pickPractice(
  pool: PuzzleRecord[], played: Record<string, string[]>, type: string, rng: Rng, avoid?: string,
): { rec: PuzzleRecord | null; played: Record<string, string[]> } {
  if (!pool.length) return { rec: null, played };
  const recent = new Set(played[type] ?? []);
  let list = pool.filter((r) => !recent.has(r.id) && r.id !== avoid);
  let mine = played[type] ?? [];
  if (!list.length) {
    const ids = new Set(pool.map((r) => r.id));
    mine = mine.filter((id) => !ids.has(id)); // 이 난이도 것만 비움 — 다른 라운드 기록은 유지
    list = pool.filter((r) => r.id !== avoid);
    if (!list.length) list = pool;
  }
  const rec = rng.pick(list);
  return { rec, played: { ...played, [type]: [...mine, rec.id] } };
}

export function freshProgress(rec: PuzzleRecord, category: string): PuzzleProgress {
  return {
    recId: rec.id, type: rec.type, category, status: 'active', elapsedMs: 0,
    hintLevels: [], wrong: 0, autoCandidates: false, moves: [],
  };
}

export function startPractice(
  data: SaveData, category: string, round: Round, pool: PuzzleRecord[], type: string, rng: Rng, avoid?: string,
): SaveData {
  const { rec, played } = pickPractice(pool, data.played, type, rng, avoid);
  if (!rec) return data;
  return { ...data, played, practice: { round, puzzle: freshProgress(rec, category) } };
}

/** 연습 문제 진행을 바꾼다. 진행 중 → 정답/포기로 바뀌는 순간 한 번만 기록에 남긴다. */
export function updatePractice(data: SaveData, next: PuzzleProgress, now = Date.now()): SaveData {
  const cur = data.practice;
  if (!cur || cur.puzzle.recId !== next.recId) return data;
  let practiceLog = data.practiceLog;
  if (cur.puzzle.status === 'active' && next.status !== 'active') {
    const entry: PracticeEntry = {
      type: next.type, category: next.category, recId: next.recId, round: cur.round, at: now,
      elapsedMs: next.elapsedMs, hintLevels: next.hintLevels, wrong: next.wrong,
      solved: next.status === 'solved', gaveUp: next.status === 'gaveup', autoCandidates: next.autoCandidates,
      score: puzzleScore(next, cur.round).score,
    };
    practiceLog = [...practiceLog, entry].slice(-PRACTICE_LOG_MAX);
  }
  return { ...data, practice: { ...cur, puzzle: next }, practiceLog };
}
