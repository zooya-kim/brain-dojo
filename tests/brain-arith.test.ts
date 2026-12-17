import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord } from '../src/core/types';
import { analyze } from '../src/puzzles/brain/arith/grade';
import { make } from '../src/puzzles/brain/arith/generator';
import { def } from '../src/puzzles/brain/arith/kind';
import { checkExpr, parseExpr, solve } from '../src/puzzles/brain/arith/logic';
import type { ArithPuzzle } from '../src/puzzles/brain/arith/types';

const load = (r: number): PuzzleRecord<ArithPuzzle, string>[] =>
  JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `arith.r${r}.json`), 'utf8'));

describe('식 파서', () => {
  it('사칙연산 우선순위와 괄호, 분수', () => {
    const r = parseExpr('8 ÷ (3 - 8 ÷ 3)');
    expect(r.ok && r.value).toEqual({ n: 24, d: 1 });
    const q = parseExpr('1 + 2 * 3');
    expect(q.ok && q.value).toEqual({ n: 7, d: 1 });
  });
  it('여러 기호 표기를 받는다 (*, /, x, ×, ÷, 전각)', () => {
    for (const s of ['(1+3)*(2+4)', '(1+3)x(2+4)', '(1+3)×(2+4)', '（１＋３）×（２＋４）', '[1+3]X[2+4]']) {
      expect(checkExpr(s, [1, 2, 3, 4], 24).status, s).toBe('ok');
    }
    expect(checkExpr('12 / (4 - 1) * 6', [1, 4, 6, 12], 24).status).toBe('ok');
  });
  it('암묵적 곱셈·음수 부호·이어 붙이기는 오류', () => {
    expect(parseExpr('2(3+4)').ok).toBe(false);
    expect(parseExpr('(3+4)2').ok).toBe(false);
    expect(parseExpr('-3+4').ok).toBe(false);
    expect(parseExpr('3 4').ok).toBe(false);
    expect(parseExpr('3 / (2 - 2)').ok).toBe(false);
  });
  it('한국어 안내문', () => {
    const nums = [3, 3, 8, 8];
    const msg = (s: string) => {
      const r = checkExpr(s, nums, 24);
      return 'msg' in r ? r.msg : r.status;
    };
    expect(msg('8 × 3')).toBe('3, 8이 빠졌어요.');
    expect(msg('8 × 3 × 3 × 8 × 8')).toBe('8은 두 번만 쓸 수 있어요.');
    expect(msg('8 + 8 + 3 + 3 + 5')).toBe('5는 주어진 수가 아니에요.');
    expect(msg('8 + 8 + 3 + 3')).toBe('결과가 22예요. 목표는 24입니다.');
    expect(msg('8 ÷ (3 - 8 ÷ 3)')).toBe('ok');
    expect(checkExpr('2 + 2', [2, 5], 7).status === 'error' && (checkExpr('2 + 2', [2, 5], 7) as { msg: string }).msg).toBe('2를 두 번 썼어요. 한 번만 쓸 수 있어요.');
    expect((checkExpr('3 + 8 ÷ 3', [3, 3, 8], 24) as { msg: string }).msg).toBe('결과가 17/3이에요. 목표는 24입니다.');
  });
});

describe('해 세기 (정규화)', () => {
  it('순서만 바꾼 식은 하나로 센다', () => {
    expect(solve([1, 2, 3, 4], 24).length).toBe(3); // 1·2·3·4, (1+2+3)·4, (1+3)·(2+4)
    expect(solve([3, 3, 8, 8], 24).length).toBe(1);
    expect(solve([1, 1, 1, 1], 24).length).toBe(0);
  });
  it('3 3 8 8 은 분수를 거쳐야만 풀린다', () => {
    const s = solve([3, 3, 8, 8], 24);
    expect(s[0].intOnly).toBe(false);
    expect(analyze({ nums: [3, 3, 8, 8], target: 24 }).tier).toBe(3);
  });
});

describe('숫자 연산 정의', () => {
  it('생성기는 시드가 같으면 같은 문제를 만든다', () => {
    const a = make(2, createRng(7), []);
    const b = make(2, createRng(7), []);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  for (const r of [1, 2, 3, 4]) {
    it(`라운드 ${r}: 힌트 3단계·해설·정답 적용이 맞다`, () => {
      for (const rec of load(r)) {
        expect(rec.explanation, rec.id).toBeTruthy();
        const st0 = def.model.init(rec);
        expect(def.model.check(rec, st0).complete).toBe(false);
        const h = def.hints.next(rec, st0)!;
        expect(h.level1.text && h.level2.text && h.level3.text).toBeTruthy();
        const st = def.model.apply(st0, h.level3.apply, rec);
        expect(def.model.check(rec, st), rec.id).toEqual({ complete: true, correct: true });
        expect(def.model.check(rec, def.model.solved(rec)).correct).toBe(true);
        expect(def.model.apply(st, { t: 'answer', value: st.value }, rec)).toBe(st);
        if (r === 4) expect(rec.puzzle.nums.length).toBe(5);
        else expect(rec.puzzle.target).toBe(24);
      }
    });
  }
  it('틀린 식은 오답', () => {
    const rec = load(1)[0];
    const st = def.model.apply(def.model.init(rec), { t: 'answer', value: rec.puzzle.nums.join(' + ') }, rec);
    expect(def.model.check(rec, st)).toEqual({ complete: true, correct: false });
  });
});
