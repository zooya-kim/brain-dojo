/** 라운드 구성: 설정의 종류별 문제 수만큼, 최근에 풀지 않은 문제를 고른다. */
import type { GameConfig } from '../core/config';
import type { Rng } from '../core/rng';
import type { Category, PuzzleRecord, Round } from '../core/types';
import type { PuzzleProgress } from './store/progress';

export interface TypeSource {
  type: string;
  category: Category;
  pool: PuzzleRecord[];
}

/**
 * @param sources 이 라운드에서 쓸 수 있는 종류와 문제 풀 (아직 만들지 않은 종류는 빠진다)
 * @param played  종류별 최근에 푼 문제 ID
 */
export function buildRound(
  cfg: GameConfig, round: Round, sources: TypeSource[], played: Record<string, string[]>, rng: Rng,
): { puzzles: PuzzleProgress[]; played: Record<string, string[]> } {
  const nextPlayed: Record<string, string[]> = { ...played };
  const out: PuzzleProgress[] = [];
  const order: Category[] = ['sudoku', 'nonogram', 'pencil', 'brain'];
  for (const cat of order) {
    const n = cfg.composition[cat] ?? 0;
    const srcs = sources.filter((s) => s.category === cat && s.pool.length > 0);
    if (!n || !srcs.length) continue;
    // 종류를 고르게 돌아가며, 같은 종류가 연달아 몰리지 않게
    let typeOrder = rng.shuffle(srcs.slice());
    if (cat === 'sudoku') {
      // 스도쿠: 첫 문제는 늘 클래식, 둘째부터는 확률적으로 변형(sudokuv) — difficulty.md A. 변형
      const classic = srcs.find((s) => s.type === 'sudoku');
      const variant = srcs.find((s) => s.type === 'sudokuv');
      if (classic) {
        typeOrder = Array.from({ length: n }, (_, k) =>
          k > 0 && variant && rng.next() < (cfg.sudokuVariantChance ?? 0) ? variant : classic);
      }
    }
    const usedHere = new Set<string>();
    for (let k = 0; k < n; k++) {
      const src = typeOrder[k % typeOrder.length];
      const recent = new Set(nextPlayed[src.type] ?? []);
      let fresh = src.pool.filter((r) => !recent.has(r.id) && !usedHere.has(r.id));
      if (!fresh.length) {
        // 다 풀었으면 이 종류 기록을 비우고 처음부터 (이번 라운드에서 고른 것만 제외)
        nextPlayed[src.type] = (nextPlayed[src.type] ?? []).filter((id) => usedHere.has(id));
        fresh = src.pool.filter((r) => !usedHere.has(r.id));
      }
      if (!fresh.length) continue;
      const rec = rng.pick(fresh);
      usedHere.add(rec.id);
      nextPlayed[src.type] = [...(nextPlayed[src.type] ?? []), rec.id];
      out.push({
        recId: rec.id, type: src.type, category: cat, status: 'active',
        elapsedMs: 0, hintLevels: [], wrong: 0, autoCandidates: false, moves: [],
      });
    }
  }
  return { puzzles: out, played: nextPlayed };
}
