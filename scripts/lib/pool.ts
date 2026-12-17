import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PuzzleRecord, Round } from '../../src/core/types';

export const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'data');

export const poolPath = (type: string, round: Round) => join(DATA_DIR, `${type}.r${round}.json`);

export function readPool(type: string, round: Round): PuzzleRecord[] {
  const p = poolPath(type, round);
  if (!existsSync(p)) return [];
  return JSON.parse(readFileSync(p, 'utf8')) as PuzzleRecord[];
}

export function writeJson(path: string, data: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data) + '\n', 'utf8');
}

/** 문자열 → 32비트 시드 */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
