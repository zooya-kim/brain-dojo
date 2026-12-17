/** 문제 풀 JSON 을 필요할 때만 불러온다 (종류·라운드별 분할 로딩). */
import type { PuzzleRecord, Round } from '../core/types';

const loaders = import.meta.glob('../data/*.r[1-4].json', { import: 'default' }) as Record<
  string,
  () => Promise<PuzzleRecord[]>
>;

const cache = new Map<string, PuzzleRecord[]>();

export async function loadPool(type: string, round: Round): Promise<PuzzleRecord[]> {
  const key = `../data/${type}.r${round}.json`;
  const hit = cache.get(key);
  if (hit) return hit;
  const load = loaders[key];
  if (!load) return [];
  const pool = await load();
  cache.set(key, pool);
  return pool;
}

export function hasPool(type: string, round: Round): boolean {
  return `../data/${type}.r${round}.json` in loaders;
}

export async function findRecord(type: string, round: Round, id: string): Promise<PuzzleRecord | undefined> {
  return (await loadPool(type, round)).find((r) => r.id === id);
}
