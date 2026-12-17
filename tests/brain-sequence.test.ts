import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord } from '../src/core/types';
import { analyze, isCorrectSeq } from '../src/puzzles/brain/sequence/analyze';
import { predict } from '../src/puzzles/brain/sequence/families';
import { make } from '../src/puzzles/brain/sequence/generator';
import { def } from '../src/puzzles/brain/sequence/kind';
import { analyzeMatrix } from '../src/puzzles/brain/sequence/matrix';
import type { Cell, SeqPuzzle } from '../src/puzzles/brain/sequence/types';

const load = (r: number): PuzzleRecord<SeqPuzzle, string>[] =>
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `sequence.r${r}.json`), 'utf8'));
const numP = (terms: (number | null)[]): SeqPuzzle => ({ kind: 'num', terms, hints: ['', '', ''], mark: [] });

describe('규칙 라이브러리', () => {
  it('대표 수열의 다음 항과 등급', () => {
    const cases: [(number | null)[], string, number][] = [
      [[1, 4, 9, 16, 25, 36, null], '49', 1], // 2차 차분
      [[1, 1, 2, 3, 5, 8, null], '13', 1], // 피보나치
      [[3, 7, 5, 9, 7, 11, null], '9', 1], // 교대
      [[2, 5, 11, 23, 47, 95, 191, null], '383', 2], // ×2+1
      [[1, 10, 2, 20, 3, 30, 4, null], '40', 2], // 두 수열 교차
      [[1, 2, 4, 7, 13, 24, 44, null], '81', 3], // 앞 세 수의 합
    ];
    for (const [t, ans, tier] of cases) {
      const a = analyze(numP(t));
      expect(a.answer, JSON.stringify(t)).toBe(ans);
      expect(a.tier, JSON.stringify(t)).toBe(tier);
    }
  });
  it('가운데 빈칸도 찾는다', () => {
    expect(analyze(numP([1, 4, 9, null, 25, 36, 49])).answer).toBe('16');
    // 2, 4, 8, ?, 32, 64 는 ×2(16)와 두 수열 교차(4, ?, 64 → 34)가 모두 맞아 유일하지 않다
    expect(analyze(numP([2, 4, 8, null, 32, 64])).count).toBe(2);
  });
  it('규칙이 여러 답을 내면 유일하지 않다', () => {
    // 1, 2, 4, ? : 3항으로 검사할 수 있는 규칙은 ×2 뿐 → 8. 한 항 더 보이면 ×2(16)와 차 1,2,3,4(11)가 갈린다
    expect([...predict([1, 2, 4, null]).keys()]).toEqual([8]);
    expect(analyze(numP([1, 2, 4, 8, 15, 26, null])).count).toBeLessThanOrEqual(2);
    expect(analyze(numP([1, 2, 4, 8, null, 32])).count).toBe(2); // 1, 4, ? 가 ×4(16)도, +3(7)도 된다
    expect(def.validator.countSolutions(numP([1, 2, 4, 7, 11, null]), 2)).toBe(1);
  });
  it('답 입력은 전각·부호를 정리한다', () => {
    const p = numP([3, 6, 1, 4, -1, 2, null]);
    expect(isCorrectSeq(p, '-3')).toBe(true);
    expect(isCorrectSeq(p, '−3')).toBe(true);
    expect(isCorrectSeq(p, ' －３ ')).toBe(true);
    expect(isCorrectSeq(p, '3')).toBe(false);
  });
  it('글자 수열: 번호 규칙 + 수', () => {
    const p: SeqPuzzle = { kind: 'sym', alphabet: 'en', terms: ['A2', 'C4', 'E8', 'G16', 'I32', null], hints: ['', '', ''], mark: [] };
    const a = analyze(p);
    expect(a.answer).toBe('K64');
    expect(a.tier).toBe(4);
    expect(isCorrectSeq(p, 'k 64')).toBe(true);
    const k: SeqPuzzle = { kind: 'sym', alphabet: 'ko', terms: ['ㄱ', 'ㄷ', 'ㅁ', 'ㅅ', 'ㅈ', null], hints: ['', '', ''], mark: [] };
    expect(analyze(k).answer).toBe('ㅋ');
  });
});

describe('행렬', () => {
  const C = (shape: number, count: number, fill = 0, size = 1): Cell => ({ shape, count, fill, size });
  it('보기 중 하나만 규칙에 맞아야 유일', () => {
    const cells = [C(0, 1), C(1, 2), C(2, 3), C(1, 1), C(2, 2), C(0, 3), C(2, 1), C(0, 2), null];
    const options = [C(1, 3), C(1, 2), C(0, 3), C(2, 3)];
    const m = analyzeMatrix(cells, options);
    expect(m.predicted).toEqual(C(1, 3));
    expect(m.matches).toEqual([0]);
    expect(m.varying.sort()).toEqual(['count', 'shape']);
    const p: SeqPuzzle = { kind: 'matrix', cells, options, hints: ['', '', ''], mark: [] };
    expect(analyze(p).tier).toBe(3);
    const dup: SeqPuzzle = { ...p, options: [...options, C(1, 3)] };
    expect(def.validator.countSolutions(dup, 2)).toBe(2);
  });
});

describe('수열·규칙 풀', () => {
  it('생성기는 시드가 같으면 같은 문제를 만든다', () => {
    for (const r of [1, 3, 4] as const) expect(JSON.stringify(make(r, createRng(5), []))).toBe(JSON.stringify(make(r, createRng(5), [])));
  });
  for (const r of [1, 2, 3, 4]) {
    it(`라운드 ${r}: 힌트·해설·정답 적용, 구성`, () => {
      const pool = load(r);
      for (const rec of pool) {
        expect(rec.explanation, rec.id).toBeTruthy();
        const h = def.hints.next(rec, def.model.init(rec))!;
        expect(h.level1.text && h.level2.text && h.level3.text).toBeTruthy();
        const st = def.model.apply(def.model.init(rec), h.level3.apply, rec);
        expect(def.model.check(rec, st), rec.id).toEqual({ complete: true, correct: true });
        expect(rec.explanation + h.level3.text).not.toMatch(/undefined|NaN|\$\{/);
        if (rec.puzzle.kind === 'matrix') expect(rec.puzzle.options.length).toBeGreaterThanOrEqual(6);
      }
      const kinds = pool.map((x) => x.puzzle.kind);
      if (r <= 2) expect(kinds.every((k) => k === 'num')).toBe(true);
      if (r === 3) expect(kinds.filter((k) => k === 'matrix').length).toBeGreaterThanOrEqual(4);
      if (r === 4) {
        expect(kinds.filter((k) => k === 'matrix').length).toBeGreaterThanOrEqual(6);
        expect(kinds.filter((k) => k === 'sym').length).toBeGreaterThanOrEqual(3);
      }
    });
  }
});
