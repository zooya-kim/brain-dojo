/**
 * 두 저장본(이 기기 ↔ 계정, 또는 기기 A ↔ 기기 B)을 하나로 합친다. 순수 함수.
 * - 기록(라운드 결과·연습 기록·푼 문제)은 합집합 → 어느 기기에서 푼 것도 사라지지 않는다.
 * - 잠금 해제·최고 기록은 더 좋은 쪽.
 * - 진행 중인 라운드·연습·설정처럼 하나만 있을 수 있는 것은 더 최근에 바뀐 쪽(savedAt).
 */
import type { Round } from '../../core/types';
import { PRACTICE_LOG_MAX, type PuzzleProgress, type RoundProgress, type SaveData } from './progress';

function unionBy<T>(a: T[], b: T[], key: (x: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of [...a, ...b]) {
    const k = key(x);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(x);
  }
  return out;
}

/** 같은 라운드 진행(시작 시각이 같음)이 두 곳에 있으면 문제마다 더 많이 진행된 쪽을 고른다. */
function mergeRound(newer: RoundProgress, older: RoundProgress): RoundProgress {
  const puzzles = newer.puzzles.map((p, i): PuzzleProgress => {
    const q = older.puzzles[i];
    if (!q || q.recId !== p.recId) return p;
    if ((p.status === 'active') !== (q.status === 'active')) return p.status === 'active' ? q : p;
    return q.elapsedMs > p.elapsedMs ? q : p;
  });
  return { ...newer, puzzles };
}

export function mergeSaves(a: SaveData, b: SaveData): SaveData {
  const [newer, older] = (a.savedAt ?? 0) >= (b.savedAt ?? 0) ? [a, b] : [b, a];

  const history = unionBy(newer.history, older.history, (r) => `${r.round}:${r.finishedAt}`)
    .sort((x, y) => x.finishedAt - y.finishedAt);
  const practiceLog = unionBy(newer.practiceLog, older.practiceLog, (e) => `${e.recId}:${e.at}`)
    .sort((x, y) => x.at - y.at)
    .slice(-PRACTICE_LOG_MAX);

  const best: SaveData['best'] = {};
  for (const r of [1, 2, 3, 4] as Round[]) {
    const x = newer.best[r];
    const y = older.best[r];
    const pick = !x ? y : !y ? x : y.percent > x.percent ? y : x;
    if (pick) best[r] = pick;
  }

  const played: SaveData['played'] = {};
  for (const t of new Set([...Object.keys(older.played), ...Object.keys(newer.played)])) {
    played[t] = [...new Set([...(older.played[t] ?? []), ...(newer.played[t] ?? [])])];
  }

  // 진행 중인 라운드: 최신 쪽 기준. 최신 쪽에 없더라도 다른 쪽 진행이 아직 끝나지 않았으면(결과가 없으면) 살린다.
  let inProgress = newer.inProgress;
  const o = older.inProgress;
  if (inProgress && o && o.startedAt === inProgress.startedAt) inProgress = mergeRound(inProgress, o);
  else if (!inProgress && o && !history.some((r) => r.round === o.round && r.finishedAt >= o.startedAt)) inProgress = o;

  // 연습 중인 문제: 최신 쪽 기준, 없으면 다른 쪽 (이미 기록에 남은 문제가 아니면)
  let practice = newer.practice;
  const op = older.practice;
  if (!practice && op && op.puzzle.status === 'active') practice = op;
  if (practice && op && practice.puzzle.recId === op.puzzle.recId && practice.round === op.round) {
    const p = practice.puzzle;
    const q = op.puzzle;
    if ((p.status === 'active') !== (q.status === 'active')) practice = p.status === 'active' ? op : practice;
    else if (q.elapsedMs > p.elapsedMs) practice = op;
  }

  return {
    version: 1,
    settings: newer.settings,
    unlocked: Math.max(newer.unlocked, older.unlocked) as Round,
    best,
    history,
    played,
    inProgress,
    practice,
    practiceLog,
    savedAt: Math.max(newer.savedAt ?? 0, older.savedAt ?? 0),
  };
}

/** 합친 결과가 원래와 내용상 같은지 (불필요한 업로드·화면 갱신을 줄이려고) */
export function sameContent(a: SaveData, b: SaveData): boolean {
  const strip = (d: SaveData) => JSON.stringify({ ...d, savedAt: 0 });
  return strip(a) === strip(b);
}
