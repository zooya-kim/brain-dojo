/** 문제 풀 전체 재검증: 유일해, 저장된 정답, 등급 = 라운드 기준, 최소 8개 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUNDS, type PuzzleRecord } from '../src/core/types';
import { fullCatalog } from '../scripts/lib/brain';

const CATALOG = await fullCatalog();

const load = (type: string, r: number): PuzzleRecord[] =>
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `${type}.r${r}.json`), 'utf8'));

for (const cat of CATALOG) {
  describe(`${cat.nameKo} 문제 풀`, () => {
    for (const r of ROUNDS) {
      const pool = load(cat.type, r);
      it(`라운드 ${r}: 8개 이상`, () => expect(pool.length).toBeGreaterThanOrEqual(8));
      it(`라운드 ${r}: 모든 문제가 유일해이고 정답이 맞다`, () => {
        for (const rec of pool) {
          expect(cat.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
          expect(cat.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        }
      });
      it(`라운드 ${r}: 등급이 기준표와 맞다`, () => {
        for (const rec of pool) {
          const g = cat.grader!.grade(rec.puzzle);
          expect(g?.tier, rec.id).toBe(r);
          expect(rec.round).toBe(r);
        }
      });
      it(`라운드 ${r}: 중복 문제가 없다`, () => {
        expect(new Set(pool.map((x) => JSON.stringify(x.puzzle))).size).toBe(pool.length);
      });
    }
  });
}

describe('노노그램 크기·컬러 기준', () => {
  it('라운드별 판 크기와 라운드 4 컬러 비중', () => {
    const size = (r: number) => load('nonogram', r).map((x) => (x.puzzle as { width: number }).width);
    expect(size(1).every((s) => s === 15)).toBe(true);
    expect(size(2).every((s) => s === 20)).toBe(true);
    expect(size(3).every((s) => s >= 20 && s <= 25)).toBe(true);
    expect(size(4).every((s) => s >= 25 && s <= 30)).toBe(true);
    const colors = load('nonogram', 4).filter((x) => (x.puzzle as { palette: string[] }).palette.length > 1).length;
    expect(colors).toBeGreaterThanOrEqual(3);
  });
});
