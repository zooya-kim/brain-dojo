/**
 * 암호 생성: 라운드에 맞는 규칙을 고르고, 낱말 목록에서 문제 낱말과 예시를 뽑는다.
 * 예시는 답이 하나로 정해질 때까지 추가(R1~R3 은 3개 이상으로 채움), R4 는 필요 없는 예시를 빼서 최소로.
 */
import { josa } from '../../../core/korean';
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { gradeCipher, ruleSentence } from './kind';
import { analyze, encode } from './rules';
import type { CipherPuzzle, Op } from './types';
import { EN_WORDS, KO_WORDS } from './words';

const caesar = (rng: Rng): Op => ({ f: 'caesar', k: 1 + rng.int(6) });

function pickRule(round: Round, rng: Rng): Op[] {
  switch (round) {
    case 1: return [rng.pick<() => Op>([() => caesar(rng), () => caesar(rng), () => caesar(rng), () => ({ f: 'atbash' }), () => ({ f: 'reverse' }), () => ({ f: 'swap' }), () => ({ f: 'num' })])()];
    case 2: return rng.pick<() => Op[]>([
      () => [{ f: 'reverse' }, caesar(rng)],
      () => [{ f: 'swap' }, caesar(rng)],
      () => [{ f: 'atbash' }, { f: 'reverse' }],
      () => [caesar(rng), { f: 'num' }],
      () => [{ f: 'reverse' }, { f: 'num' }],
      () => [{ f: 'atbash' }, { f: 'num' }],
      () => [{ f: 'swap' }, { f: 'atbash' }],
      () => [{ f: 'atbash' }, caesar(rng)],
    ])();
    case 3: return [rng.pick<() => Op>([
      () => ({ f: 'cho', k: 1 + rng.int(3) }),
      () => ({ f: 'cho', k: 1 + rng.int(3) }),
      () => ({ f: 'vowel', m: rng.int(2) }),
      () => ({ f: 'jung', k: 1 + rng.int(2) }),
      () => ({ f: 'jong', k: 1 + rng.int(2) }),
      () => ({ f: 'cj' }),
      () => ({ f: 'jamo' }),
    ])()];
    case 4: {
      const jam = rng.pick<() => Op>([
        () => ({ f: 'cho', k: 1 + rng.int(3) }),
        () => ({ f: 'vowel', m: rng.int(2) }),
        () => ({ f: 'jung', k: 1 + rng.int(2) }),
        () => ({ f: 'jong', k: 1 + rng.int(2) }),
        () => ({ f: 'cj' }),
      ])();
      const other = rng.pick<() => Op>([
        () => ({ f: 'reverse' }),
        () => ({ f: 'swap' }),
        () => ({ f: 'cho', k: 1 + rng.int(3) }),
        () => ({ f: 'vowel', m: rng.int(2) }),
        () => ({ f: 'jong', k: 1 + rng.int(2) }),
        () => ({ f: 'jamo' }),
      ])();
      if (other.f === jam.f) return [];
      if (other.f === 'jamo') return [jam, other];
      return rng.next() < 0.5 ? [jam, other] : [other, jam];
    }
  }
}

export const make: Maker = (round, rng, existing) => {
  const lang = round <= 2 ? 'en' : 'ko';
  const rule = pickRule(round, rng);
  if (!rule.length) return null;
  const usedAnswers = new Set(existing.map((r) => r.solution as string));
  const hasNum = rule.some((o) => o.f === 'num');
  const words = (lang === 'en' ? EN_WORDS : KO_WORDS).filter((w) => {
    const c = encode(rule, w);
    return c !== null && c !== w && (!hasNum || w.length <= 5);
  });
  if (words.length < 8) return null;
  rng.shuffle(words);
  const qi = words.findIndex((w) => !usedAnswers.has(w));
  if (qi < 0) return null;
  const answer = words[qi];
  const question = encode(rule, answer)!;
  const pool = words.filter((w) => w !== answer);
  const examples: [string, string][] = [];
  let unique = false;
  for (const w of pool) {
    if (examples.length >= 4) break;
    examples.push([w, encode(rule, w)!]);
    if (examples.length >= 2 && analyze({ lang, examples, question }).answers.length === 1) {
      unique = true;
      break;
    }
  }
  if (!unique) return null;
  if (round === 4) {
    for (const ex of rng.shuffle(examples.slice())) {
      const rest = examples.filter((x) => x !== ex);
      if (rest.length >= 2 && analyze({ lang, examples: rest, question }).answers.length === 1) examples.splice(examples.indexOf(ex), 1);
    }
  } else {
    const want = round === 2 ? 4 : 3;
    for (const w of pool.slice(examples.length)) {
      if (examples.length >= want) break;
      examples.push([w, encode(rule, w)!]);
    }
  }
  const puzzle: CipherPuzzle = { lang, examples, question, rule };
  const grade = gradeCipher(puzzle);
  if (!grade || grade.tier !== round) return null;
  const rs = ruleSentence(rule);
  const explanation = `${rule.length > 1 ? `원문에 ${josa(rs, '을', '를')} 차례로 적용해 암호를 만들었어요.` : `규칙은 ${josa(rs, '이에요', '예요')}.`} 예를 들어 ${examples[0][0]} → ${josa(examples[0][1], '이', '가')} 돼요. 거꾸로 풀면 ${josa(question, '은', '는')} ${josa(answer, '이에요', '예요')}.`;
  return { puzzle, solution: answer, grade, explanation, meta: { source: 'generated', note: rule.map((o) => o.f).join('+') } };
};
