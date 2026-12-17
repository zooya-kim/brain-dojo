/**
 * 암호·글자. 유일성 = 규칙 모음(시저 1~25, 아트바시, 뒤집기, 두 글자씩 바꾸기, 알파벳 번호, 자리마다 밀기,
 * 열쇠 단어 밀기 / 초성·모음·받침 밀기, 모음 짝 바꾸기, 초성↔받침, 음절 뒤집기·바꾸기, 자모 풀어 뒤집기,
 * 그리고 두 규칙의 모든 조합) 중 예시와 맞는 규칙이 모두 같은 답을 내야 한다.
 * 등급 = 예시와 맞는 가장 단순한 규칙:
 *   R1: 영어, 규칙 1개 (시저·아트바시·뒤집기·두 글자 바꾸기·알파벳 번호)
 *   R2: 영어, 규칙 2개를 차례로 (규칙 1개로는 설명 안 됨)
 *   R3: 한글, 자모 규칙 1개 (초성·모음·받침·초성↔받침·자모 풀어 뒤집기)
 *   R4: 한글, 규칙 2개(자모 규칙 포함) + 예시가 최소 (예시를 하나라도 빼면 답이 둘 이상)
 */
import { josa } from '../../../core/korean';
import type { GradeResult, Grader, PuzzleRecord, Round, Validator } from '../../../core/types';
import { answerModel, fixedHints, normalizeText } from '../common/answer';
import type { BrainDef } from '../common/def';
import { analyze, decode, encode } from './rules';
import type { CipherPuzzle, CipherSolution, Op } from './types';

type Rec = PuzzleRecord<CipherPuzzle, CipherSolution>;

const JAMO_FAMILIES = new Set(['cho', 'vowel', 'jung', 'jong', 'cj', 'jamo']);

export const answerOf = (p: CipherPuzzle) => decode(p.rule, p.question);

const validator: Validator<CipherPuzzle, CipherSolution> = {
  countSolutions: (p, limit) => Math.min(analyze(p).answers.length, limit),
  isSolution: (p, s) => {
    if (!p.examples.every(([a, b]) => encode(p.rule, a) === b)) return false;
    const ans = answerOf(p);
    return ans !== null && typeof s === 'string' && normalizeText(s) === normalizeText(ans);
  },
};

/** 예시를 하나라도 빼면 답이 둘 이상이 되는가 */
export function examplesMinimal(p: CipherPuzzle): boolean {
  return p.examples.every((_, j) => analyze({ ...p, examples: p.examples.filter((__, x) => x !== j) }).answers.length >= 2);
}

export function gradeCipher(p: CipherPuzzle): GradeResult | null {
  const a = analyze(p);
  if (a.answers.length !== 1 || !a.simplest) return null;
  const fams = a.simplest.map((o) => o.f);
  const hardest = a.minSize >= 2 && a.simplest.length === 1 ? 'keyword' : fams.join('+');
  let tier: Round | null = null;
  if (p.lang === 'en' && a.minSize === 1) tier = 1;
  else if (p.lang === 'en' && a.minSize === 2) tier = 2;
  else if (p.lang === 'ko' && a.minSize === 1 && JAMO_FAMILIES.has(fams[0])) tier = 3;
  else if (p.lang === 'ko' && a.minSize === 2 && fams.some((f) => JAMO_FAMILIES.has(f)) && p.examples.length >= 2 && examplesMinimal(p)) tier = 4;
  if (!tier) return null;
  const score = a.minSize * 10 - p.examples.length * 2 + [...p.question].length;
  return { tier, hardest, techniqueCounts: Object.fromEntries(fams.map((f) => [f, 1])), score };
}

const grader: Grader<CipherPuzzle> = { grade: gradeCipher };

// ── 규칙 설명 ─────────────────────────────────────
export function describeOp(o: Op): string {
  switch (o.f) {
    case 'caesar': return o.k <= 13 ? `알파벳을 ${o.k}칸 뒤로 밀기 (Z 다음은 A)` : `알파벳을 ${26 - o.k}칸 앞으로 당기기 (A 앞은 Z)`;
    case 'atbash': return '알파벳을 거꾸로 짝짓기 (A↔Z, B↔Y, C↔X …)';
    case 'reverse': return '글자 순서 뒤집기';
    case 'swap': return '앞에서부터 두 글자씩 자리 바꾸기';
    case 'num': return '글자를 알파벳 순서 번호로 바꾸기 (A=1, B=2 …)';
    case 'pos': return `글자마다 다르게 밀기 (첫 글자 ${o.k}칸, 한 글자마다 ${o.s > 0 ? '1칸 더' : '1칸 덜'})`;
    case 'cho': return `초성(첫 자음)을 ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ 순서로 ${o.k}칸 뒤로 밀기 (ㅎ 다음은 ㄱ)`;
    case 'vowel': return o.m === 0 ? '모음 짝 바꾸기 (ㅏ↔ㅓ, ㅗ↔ㅜ, ㅐ↔ㅔ, ㅑ↔ㅕ, ㅛ↔ㅠ)' : '모음 짝 바꾸기 (ㅏ↔ㅗ, ㅓ↔ㅜ, ㅑ↔ㅛ, ㅕ↔ㅠ)';
    case 'jung': return `모음을 ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ 순서로 ${o.k}칸 뒤로 밀기 (ㅣ 다음은 ㅏ)`;
    case 'jong': return `받침을 (없음)·ㄱ·ㄴ·ㄹ·ㅁ·ㅂ·ㅇ 순서로 ${o.k}칸 뒤로 밀기 (ㅇ 다음은 받침 없음)`;
    case 'cj': return '글자마다 초성과 받침을 맞바꾸기 (받침 없는 글자는 그대로)';
    case 'jamo': return '글자를 자음·모음 낱자로 풀어 쓴 뒤 순서를 통째로 뒤집기';
  }
}

const LOOK: Record<Op['f'], string> = {
  caesar: '원문과 암호의 같은 자리 글자가 알파벳 순서로 몇 칸 떨어져 있는지 세어 보세요.',
  atbash: '원문의 A·B·C가 암호에서 무엇이 되는지, 알파벳의 양 끝을 짝지어 보세요.',
  reverse: '원문과 암호에 쓰인 글자를 비교해 보세요. 같은 글자들이 자리만 바뀌었나요?',
  swap: '원문과 암호를 앞에서부터 두 글자씩 끊어서 비교해 보세요.',
  num: '숫자가 알파벳의 몇 번째 글자인지 떠올려 보세요.',
  pos: '자리마다 몇 칸 밀렸는지 따로 세어 보세요.',
  cho: '각 글자의 첫 자음(초성)만 골라 원문과 비교해 보세요.',
  vowel: '각 글자의 모음만 골라 원문과 비교해 보세요.',
  jung: '각 글자의 모음만 골라 원문과 비교해 보세요.',
  jong: '각 글자의 받침만 골라 원문과 비교해 보세요.',
  cj: '각 글자의 첫 자음과 받침을 함께 비교해 보세요.',
  jamo: '암호의 낱자를 끝에서부터 읽어 보세요.',
};

const FAMILY: Record<Op['f'], string> = {
  caesar: '알파벳 밀기(시저 암호)', atbash: '거꾸로 짝짓기(아트바시)', reverse: '순서 뒤집기', swap: '두 글자씩 자리 바꾸기',
  num: '알파벳 번호', pos: '자리마다 밀기', cho: '초성 밀기', vowel: '모음 짝 바꾸기', jung: '모음 밀기', jong: '받침 밀기',
  cj: '초성·받침 맞바꾸기', jamo: '자모 풀어 뒤집기',
};

export function ruleSentence(ops: Op[]): string {
  return ops.length === 1 ? `‘${describeOp(ops[0])}’` : ops.map((o, i) => `${i + 1}) ‘${describeOp(o)}’`).join(', ');
}

const model = answerModel<CipherPuzzle, CipherSolution>({
  isCorrect: (rec: Rec, v) => normalizeText(v) === normalizeText(rec.solution),
  solvedValue: (rec: Rec) => rec.solution,
});

const hints = fixedHints((rec: Rec) => {
  const p = rec.puzzle;
  const ops = p.rule;
  const l1 = ops.length === 1 ? LOOK[ops[0].f] : `${LOOK[ops[0].f]} 규칙이 두 가지 겹쳐 있어요.`;
  const l2 = ops.length === 1
    ? `규칙의 종류: ${FAMILY[ops[0].f]}.`
    : `두 규칙을 차례로 적용했어요: 먼저 ${FAMILY[ops[0].f]}, 다음에 ${FAMILY[ops[1].f]}.`;
  const rs = ruleSentence(ops);
  const l3 = `규칙은 ${ops.length > 1 ? `${josa(rs, '을', '를')} 차례로 적용하는 것이에요` : josa(rs, '이에요', '예요')}. 거꾸로 풀면 ${josa(p.question, '은', '는')} ${josa(rec.solution, '이에요', '예요')}.`;
  return { l1, l2, l3, techniqueId: `cipher-${ops.map((o) => o.f).join('-')}`, apply: { t: 'answer' as const, value: rec.solution } };
});

export const def: BrainDef = {
  type: 'cipher',
  nameKo: '암호·글자',
  rulesKo: [
    '위의 예시는 모두 같은 규칙으로 원문을 암호로 바꾼 것이에요.',
    '원문과 암호를 비교해 규칙을 찾고, 마지막 암호를 풀어 원래 낱말을 입력하세요.',
    '규칙은 한 가지일 수도 있고, 두 가지를 차례로 적용한 것일 수도 있어요. 영어 답은 대소문자를 가리지 않아요.',
    '한글 규칙은 글자를 초성·모음·받침으로 나누어 생각하면 보여요.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: false,
};
