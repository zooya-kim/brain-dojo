/** 숫자 연산: 문제 글·힌트·해설 문장 (순수 TS) */
import { type Frac, fracToString } from '../../../core/fraction';
import { josa } from '../../../core/korean';
import type { FixedHintTexts } from '../common/answer';
import { analyze } from './grade';
import type { ArithPuzzle } from './types';

const fv = (f: Frac) => fracToString(f);
const fp = (f: Frac) => (f.d === 1 && f.n >= 0 ? `${f.n}` : `(${fracToString(f)})`);

export function promptText(p: ArithPuzzle): string {
  return `주어진 수 ${p.nums.length}개를 **모두 한 번씩** 써서 **${p.target}**${josa(String(p.target), '을', '를').slice(String(p.target).length)} 만드는 식을 쓰세요.`;
}

export function arithHints(p: ArithPuzzle): FixedHintTexts | null {
  const a = analyze(p);
  const best = a.solutions[0];
  if (!best) return null;
  const T = p.target;
  const { op, a: x, b: y } = best.top;
  const l1 = {
    '×': `마지막 계산을 곱하기로 생각해 보세요. ${josa(String(T), '이', '가')} 되는 두 수의 곱을 찾는 거예요.`,
    '÷': `마지막 계산을 나누기로 생각해 보세요. 어떤 수를 다른 수(분수일 수도 있어요)로 나눠 ${josa(String(T), '을', '를')} 만들어요.`,
    '+': `마지막 계산을 더하기로 생각해 보세요. 두 덩어리의 합이 ${josa(String(T), '이', '가')} 되도록 나눠 봐요.`,
    '-': `마지막 계산을 빼기로 생각해 보세요. 큰 수를 만든 다음 조금 빼서 ${josa(String(T), '을', '를')} 맞춰요.`,
  }[op];
  const pair = `${fp(x)} ${op} ${fp(y)} = ${T}`;
  let l2 = `${josa(pair, '을', '를')} 노려 보세요.`;
  if (best.firstFrac) l2 = `먼저 분수 하나를 만들어야 해요 (예: ${fv(best.firstFrac)}). 그다음 ${josa(pair, '을', '를')} 노려 보세요.`;
  else if (!best.easy) l2 = `중간에 100이 넘는 큰 수를 거쳐야 해요. ${josa(pair, '을', '를')} 노려 보세요.`;
  const l3 = `${best.expr} = ${T}. 계산 순서: ${best.steps.join(', ')}.`;
  return { l1, l2, l3, apply: { t: 'answer', value: best.expr } };
}

export function explainText(p: ArithPuzzle): string {
  const a = analyze(p);
  const best = a.solutions[0];
  if (!best) return '';
  const n = a.solutions.length;
  const count = n === 1 ? '순서만 바꾼 식을 같은 것으로 보면 해는 이것 하나뿐이에요.' : `순서만 바꾼 식을 같은 것으로 보면 서로 다른 해는 ${n}가지예요.`;
  const via = best.firstFrac ? ` 중간에 분수 ${josa(fv(best.firstFrac), '을', '를')} 거치는 것이 열쇠예요.` : '';
  return `예: ${best.expr} = ${p.target}. ${best.steps.join(', ')} 순서로 계산해요.${via} ${count}`;
}
