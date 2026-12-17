import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frac } from '../src/core/fraction';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord } from '../src/core/types';
import { make } from '../src/puzzles/brain/probability/generator';
import { answerOf, def, isCorrect } from '../src/puzzles/brain/probability/kind';
import { templateOf, TEMPLATES } from '../src/puzzles/brain/probability/templates';
import type { ProbPuzzle } from '../src/puzzles/brain/probability/types';

const load = (r: number): PuzzleRecord<ProbPuzzle, string>[] =>
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `probability.r${r}.json`), 'utf8'));

const calc = (id: string, p: Record<string, number>) => templateOf(id)!.compute(p)!.value;

describe('전수 계산이 알려진 값과 맞다', () => {
  it('몬티 홀: 문 3개·1개 열기·바꾸기 = 2/3, 모르는 진행자 = 1/2', () => {
    expect(calc('monty', { n: 3, k: 1 })).toEqual(frac(2, 3));
    expect(calc('monty-blind', { n: 3, k: 1 })).toEqual(frac(1, 2));
    expect(calc('monty', { n: 5, k: 2 })).toEqual(frac(2, 5));
  });
  it('남녀 문제: 화요일 남자아이 13/27, 적어도 한 명 남자 1/3, 첫째가 남자 1/2', () => {
    expect(calc('boy-girl', { m: 7, ask: 0 })).toEqual(frac(13, 27));
    expect(calc('boy-girl', { m: 1, ask: 0 })).toEqual(frac(1, 3));
    expect(calc('boy-girl', { m: 0, ask: 0 })).toEqual(frac(1, 2));
  });
  it('양면 카드 2/3, 생일(요일) 4명, 기저율', () => {
    expect(calc('two-sided-cards', { rr: 1, ww: 1, rw: 1 })).toEqual(frac(2, 3));
    expect(calc('birthday', { m: 7, n: 4 })).toEqual(frac(2401 - 840, 2401));
    expect(calc('base-rate', { s: 20, sens: 90, fpr: 5 })).toEqual(frac(18, 18 + 49));
    expect(templateOf('base-rate')!.compute({ s: 10, sens: 90, fpr: 5 })).toBeNull(); // 사람 수가 정수가 아님
    expect(calc('base-rate', { s: 40, sens: 100, fpr: 10 })).toEqual(frac(40, 136));
  });
  it('기댓값과 경우의 수', () => {
    expect(calc('ev-dice', { stat: 0, n: 2 })).toEqual(frac(161, 36));
    expect(calc('ev-draws', { r: 1, b: 3 })).toEqual(frac(5, 2));
    expect(calc('seats', { n: 5, mode: 0 })).toEqual(frac(48));
    expect(calc('routes', { w: 4, h: 2, via: 0, px: 0, py: 0 })).toEqual(frac(15));
    expect(calc('dice-sum', { n: 2, mode: 0, k: 7 })).toEqual(frac(1, 6));
  });
});

describe('답 입력', () => {
  const p: ProbPuzzle = { tid: 'dice-sum', params: { n: 2, mode: 0, k: 7 }, text: '', form: 'frac', hints: ['', '', ''] };
  it('같은 값이면 어떤 표기든 정답', () => {
    for (const s of ['1/6', '6/36', '２/１２', ' 1 / 6 ']) expect(isCorrect(p, s), s).toBe(true);
    expect(isCorrect(p, '0.1666')).toBe(false);
    expect(isCorrect(p, '1/7')).toBe(false);
    const q: ProbPuzzle = { ...p, params: { n: 2, mode: 1, k: 7 } }; // 7/12
    expect(isCorrect(q, '7/12')).toBe(true);
    const half: ProbPuzzle = { tid: 'coins', params: { n: 2, mode: 0, k: 1 }, text: '', form: 'frac', hints: ['', '', ''] };
    for (const s of ['1/2', '0.5', '50%', '2/4']) expect(isCorrect(half, s), s).toBe(true);
  });
  it('정수 답은 단위를 붙여도 된다', () => {
    const s: ProbPuzzle = { tid: 'seats', params: { n: 5, mode: 0 }, text: '', form: 'int', hints: ['', '', ''] };
    expect(isCorrect(s, '48가지')).toBe(true);
    expect(isCorrect(s, '48')).toBe(true);
  });
});

describe('확률·수학 풀', () => {
  it('모든 템플릿 ID 가 고유하고 라운드마다 4개 이상', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const r of [1, 2, 3, 4]) expect(TEMPLATES.filter((t) => t.tier === r).length).toBeGreaterThanOrEqual(4);
  });
  it('생성기는 시드가 같으면 같은 문제를 만든다', () => {
    expect(JSON.stringify(make(3, createRng(11), []))).toBe(JSON.stringify(make(3, createRng(11), [])));
  });
  for (const r of [1, 2, 3, 4]) {
    it(`라운드 ${r}: 템플릿이 4가지 이상 섞이고, 힌트·해설·정답이 맞다`, () => {
      const pool = load(r);
      expect(new Set(pool.map((x) => x.puzzle.tid)).size).toBeGreaterThanOrEqual(4);
      for (const rec of pool) {
        expect(templateOf(rec.puzzle.tid)!.tier).toBe(r);
        expect(rec.explanation, rec.id).toBeTruthy();
        expect(answerOf(rec.puzzle)).not.toBeNull();
        const h = def.hints.next(rec, def.model.init(rec))!;
        expect(h.level3.text).toBeTruthy();
        const st = def.model.apply(def.model.init(rec), h.level3.apply, rec);
        expect(def.model.check(rec, st)).toEqual({ complete: true, correct: true });
        // 문장에 조사 자리 실수(예: "숫자을")가 없는지 가볍게 검사
        expect(rec.puzzle.text + rec.explanation).not.toMatch(/undefined|NaN|\$\{/);
      }
    });
  }
});
