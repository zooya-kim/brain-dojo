import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import { ROUNDS, type PuzzleRecord } from '../src/core/types';
import type { AnswerState } from '../src/puzzles/brain/common/answer';
import { make } from '../src/puzzles/brain/cipher/generator';
import { def, examplesMinimal } from '../src/puzzles/brain/cipher/kind';
import { analyze, dec, enc, fromJamo, library, toJamo } from '../src/puzzles/brain/cipher/rules';
import type { CipherPuzzle, CipherSolution } from '../src/puzzles/brain/cipher/types';
import { EN_WORDS, KO_WORDS } from '../src/puzzles/brain/cipher/words';

type Rec = PuzzleRecord<CipherPuzzle, CipherSolution>;
const load = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `cipher.r${r}.json`), 'utf8'));

describe('암호 규칙 엔진', () => {
  it('모든 규칙은 되돌릴 수 있다 (적용 → 되돌리기 = 원문)', () => {
    for (const lang of ['en', 'ko'] as const) {
      const words = lang === 'en' ? EN_WORDS : KO_WORDS;
      for (const ops of library(lang)) {
        if (ops.length !== 1) continue;
        for (const w of words) {
          const c = enc(ops[0], w);
          if (c === null) continue;
          expect(dec(ops[0], c), `${JSON.stringify(ops)} ${w}`).toBe(w);
        }
      }
    }
  });
  it('한글 음절 ↔ 자모 낱자', () => {
    for (const w of KO_WORDS) expect(fromJamo(toJamo(w))).toBe(w);
    expect(toJamo('강물')).toBe('ㄱㅏㅇㅁㅜㄹ');
    expect(enc({ f: 'cho', k: 1 }, '가나')).toBe('나다');
    expect(enc({ f: 'cho', k: 1 }, '하')).toBe('가');
    expect(enc({ f: 'vowel', m: 0 }, '고마')).toBe('구머');
    expect(enc({ f: 'jong', k: 1 }, '가')).toBe('각');
    expect(enc({ f: 'cj' }, '강')).toBe('악');
    expect(enc({ f: 'jamo' }, '강물')).toBe('ㄹㅜㅁㅇㅏㄱ');
    expect(enc({ f: 'caesar', k: 3 }, 'XYZ')).toBe('ABC');
    expect(enc({ f: 'num' }, 'CAT')).toBe('3-1-20');
  });
});

describe('암호 문제 풀', () => {
  for (const r of ROUNDS) {
    const pool = load(r);
    it(`라운드 ${r}: 8개 이상, 유일한 답·정답·등급·해설`, () => {
      expect(pool.length).toBeGreaterThanOrEqual(8);
      for (const rec of pool) {
        expect(def.validator.countSolutions(rec.puzzle, 2), rec.id).toBe(1);
        expect(analyze(rec.puzzle).answers).toEqual([rec.solution]);
        expect(def.validator.isSolution(rec.puzzle, rec.solution), rec.id).toBe(true);
        const g = def.grader.grade(rec.puzzle);
        expect(g?.tier, rec.id).toBe(r);
        expect(g?.hardest).toBe(rec.grade.hardest);
        expect(rec.puzzle.examples.length).toBeGreaterThanOrEqual(2);
        expect(rec.puzzle.examples.length).toBeLessThanOrEqual(4);
        expect(rec.explanation).toContain(rec.solution);
        if (r === 4) expect(examplesMinimal(rec.puzzle)).toBe(true);
        expect(rec.puzzle.lang).toBe(r <= 2 ? 'en' : 'ko');
      }
    });
  }
  it('같은 라운드에 같은 답이 두 번 나오지 않는다', () => {
    for (const r of ROUNDS) {
      const ans = load(r).map((x) => x.solution);
      expect(new Set(ans).size).toBe(ans.length);
    }
  });
});

describe('암호 모델과 힌트', () => {
  it('답 입력: 대소문자·공백·NFD 를 가리지 않는다', () => {
    const en = load(1)[0];
    const st = (v: string) => def.model.apply(def.model.init(en), { t: 'answer', value: v }, en) as AnswerState;
    expect(def.model.check(en, st(` ${en.solution.toLowerCase()} `)).correct).toBe(true);
    expect(def.model.check(en, st('zzzz')).correct).toBe(false);
    const ko = load(3)[0];
    const nfd = ko.solution.normalize('NFD');
    const s2 = def.model.apply(def.model.init(ko), { t: 'answer', value: nfd }, ko) as AnswerState;
    expect(def.model.check(ko, s2).correct).toBe(true);
    expect(def.autoCheck).toBe(false);
  });
  it('3단계 힌트는 규칙과 답을 알려 주고, 적용하면 정답', () => {
    for (const r of ROUNDS) for (const rec of load(r)) {
      const h = def.hints.next(rec, def.model.init(rec))!;
      expect(h.level3.text).toContain(rec.solution);
      const st = def.model.apply(def.model.init(rec), h.level3.apply, rec);
      expect(def.model.check(rec, st).correct).toBe(true);
    }
  });
});

describe('암호 생성기', () => {
  it('같은 시드 → 같은 문제 (결정적)', () => {
    let a = null, b = null;
    for (let s = 1; s < 50 && !a; s++) {
      a = make(4, createRng(s), []);
      b = make(4, createRng(s), []);
    }
    expect(a).toBeTruthy();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
