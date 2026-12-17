/** 라운드 2: 조건부 확률 (조건에 맞는 결과만 남긴 표본공간에서 다시 센다) */
import { div, eq, frac, mul } from '../../../core/fraction';
import { josa } from '../../../core/korean';
import { combos, condProb, countProb, fs, KN, orderedPairs, range, tuples, type Weighted, wsum , ratio } from './enumerate';
import { ida } from './tpl1';
import type { Template } from './types';

const inR = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;
const COLORS: [string, string][] = [['빨간', '파란'], ['흰', '검은'], ['노란', '초록']];
const ITEMS = ['공', '구슬', '사탕'];

// ── 주사위 두 개 + 조건 ─────────────────────────
type D2 = number[];
const COND: ((d: D2, s: number) => boolean)[] = [
  (d, s) => d[0] + d[1] >= s,
  (d, s) => d[0] === s || d[1] === s,
  (d) => d[0] !== d[1],
  (d) => (d[0] + d[1]) % 2 === 1,
];
const EVENT: ((d: D2, t: number) => boolean)[] = [
  (d) => (d[0] * d[1]) % 2 === 0,
  (d) => d[0] === d[1],
  (d, t) => d[0] + d[1] === t,
  (d) => d[0] === 6 || d[1] === 6,
  (d, t) => Math.max(d[0], d[1]) === t,
];

const diceCond: Template = {
  id: 'dice-cond',
  tier: 2,
  form: 'frac',
  sample(rng) {
    const c = rng.int(4);
    const s = c === 0 ? 7 + rng.int(4) : c === 1 ? 1 + rng.int(6) : 0;
    const e = rng.int(5);
    const t = e === 2 ? 4 + rng.int(6) : e === 4 ? 3 + rng.int(4) : 0;
    return { c, s, e, t };
  },
  compute({ c, s, e, t }) {
    if (!inR(c, 0, 3) || !inR(e, 0, 4) || !inR(s, 0, 12) || !inR(t, 0, 12)) return null;
    const sp = tuples(6, 2);
    const r = condProb(sp, (d) => COND[c](d, s), (d) => EVENT[e](d, t));
    if (!r || r.fav === 0 || r.fav === r.tot) return null;
    // 조건이 아무 정보도 주지 않는(독립인) 조합은 재미가 없어 뺀다
    if (eq(r.value, countProb(sp, (d) => EVENT[e](d, t)).value)) return null;
    return r;
  },
  render({ c, s, e, t }, r, rng) {
    const quote = [`합이 ${s} 이상이야`, `적어도 하나는 ${josa(String(s), '이야', '야')}`, '두 눈은 서로 달라', '합이 홀수야'][c];
    const sentence = [`두 눈의 합이 ${s} 이상이었습니다`, `적어도 한 개는 ${s}의 눈이 나왔습니다`, '두 눈이 서로 달랐습니다', '두 눈의 합이 홀수였습니다'][c];
    const short = [`합이 ${s} 이상`, `적어도 하나가 ${s}`, '두 눈이 다름', '합이 홀수'][c];
    const ev = ['두 눈의 곱이 짝수일', '두 눈이 같을', `두 눈의 합이 ${t}일`, '적어도 하나가 6일', `두 눈 중 큰 수가 ${t}일`][e];
    const evShort = ['곱이 짝수', '두 눈이 같음', `합이 ${t}`, '6이 있음', `큰 수가 ${t}`][e];
    const text = rng.int(2)
      ? `주사위 두 개를 던졌더니 ${sentence}. 이때 ${ev} 확률을 구하세요.`
      : `친구가 주사위 두 개를 던지고 결과를 가린 채 “${quote}”라고만 알려 주었습니다. ${ev} 확률은 얼마인가요?`;
    return {
      text,
      hints: [
        `36가지 순서쌍 가운데 ‘${short}’에 맞는 것만 남기세요. 그것이 새로운 전체예요.`,
        `조건에 맞는 순서쌍 수를 세고, 그 안에서 ‘${evShort}’인 것을 세어 나누세요.`,
        `조건에 맞는 경우 ${r.tot}가지 중 ${r.fav}가지 → ${ida(ratio(r.fav!, r.tot!, r.value))}.`,
      ],
      explanation: `‘${short}’인 순서쌍은 ${r.tot}가지이고, 그중 ‘${evShort}’인 것은 ${r.fav}가지라서 ${ida(ratio(r.fav!, r.tot!, r.value))}.`,
    };
  },
};

const coinCond: Template = {
  id: 'coin-cond',
  tier: 2,
  form: 'frac',
  sample(rng) {
    const n = 3 + rng.int(3);
    const k = 1 + rng.int(2);
    const j = k + 1 + rng.int(n - k);
    return { n, k, j };
  },
  compute({ n, k, j }) {
    if (!inR(n, 2, 6) || !inR(k, 1, n - 1) || !inR(j, k, n)) return null;
    return condProb(tuples(2, n), (t) => t.filter((x) => x === 1).length >= k, (t) => t.filter((x) => x === 1).length === j);
  },
  render({ n, k, j }, r, rng) {
    const quiz = rng.int(2) === 1;
    const evq = j === n ? '모두' : `정확히 ${j}문제`;
    const evc = j === n ? '모두 앞면이' : `앞면이 정확히 ${j}개`;
    const text = quiz
      ? `${n}문제짜리 OX 퀴즈의 답을 모두 동전을 던져 찍었습니다. 채점한 선생님이 “적어도 ${k}문제는 맞았어”라고만 알려 주었을 때, ${evq} 맞혔을 확률은 얼마인가요?`
      : `동전 ${KN[n]} 개를 던진 뒤, 결과를 본 진행자가 “앞면이 적어도 ${k}개 나왔어”라고 알려 주었습니다. ${evc} 나왔을 확률은 얼마인가요?`;
    const unit = quiz ? '문제' : '개';
    return {
      text,
      hints: [
        `모든 결과 ${2 ** n}가지 가운데 ‘${k}${unit} 이상’인 것만 남기세요.`,
        `‘${k}${unit} 이상’인 경우는 전체에서 ${k === 1 ? '하나도 없는 경우' : '0개·1개인 경우'}를 빼면 쉽게 셀 수 있어요.`,
        `조건에 맞는 ${r.tot}가지 중 ${j}${unit}인 것은 ${r.fav}가지 → ${ida(fs(r.value))}.`,
      ],
      explanation: `${quiz ? '맞음·틀림' : '앞·뒤'}를 적은 ${2 ** n}가지 가운데 조건에 맞는 것은 ${r.tot}가지이고, 그중 ${j}${unit}인 것은 ${r.fav}가지라서 ${ida(ratio(r.fav!, r.tot!, r.value))}.`,
    };
  },
};

const bagCond: Template = {
  id: 'bag-cond',
  tier: 2,
  form: 'frac',
  sample(rng) {
    return { r: 2 + rng.int(4), b: 2 + rng.int(4), mode: rng.int(2) };
  },
  compute({ r, b, mode }) {
    if (!inR(r, 1, 8) || !inR(b, 1, 8) || !inR(mode, 0, 1)) return null;
    // 공에 번호를 붙인다: 0..r-1 은 첫째 색, 나머지는 둘째 색
    const balls = range(0, r + b - 1);
    const red = (x: number) => x < r;
    if (mode === 0) return condProb(orderedPairs(balls), ([, y]) => red(y), ([x]) => red(x));
    return condProb(combos(balls, 2), ([x, y]) => red(x) || red(y), ([x, y]) => red(x) && red(y));
  },
  render({ r, b, mode }, res, rng) {
    const [c1, c2] = rng.pick(COLORS);
    const item = rng.pick(ITEMS);
    const was = josa(item, '이었습니다', '였습니다');
    const head = `주머니에 ${c1} ${item} ${r}개와 ${c2} ${item} ${b}개가 들어 있습니다.`;
    if (mode === 0) {
      return {
        text: `${head} 하나를 꺼내 보지 않고 옆에 둔 다음, 하나를 더 꺼냈더니 ${c1} ${was}. 처음 꺼낸 것도 ${c1} ${item}일 확률은 얼마인가요?`,
        hints: [
          `‘두 번째가 ${c1} ${item}’인 경우만 남기고, 그 안에서 첫 번째도 ${c1} ${item}인 경우를 세세요.`,
          `${item}에 번호를 붙여 (첫째, 둘째) 순서쌍으로 세면 모두 같은 확률이에요. 두 번째가 ${c1} ${item}인 순서쌍은 ${res.tot}가지예요.`,
          `그중 첫 번째도 ${c1} ${item}인 것은 ${res.fav}가지 → ${ida(ratio(res.fav!, res.tot!, res.value))}.`,
        ],
        explanation: `두 번째가 ${c1} ${item}인 (첫째, 둘째) 순서쌍 ${res.tot}가지 가운데 첫째도 ${c1} ${item}인 것이 ${res.fav}가지라서 ${ida(fs(res.value))}. 첫 번째를 보지 않았으니, ${c1} ${item} 하나를 먼저 빼고 남은 ${r + b - 1}개에서 꺼내는 것과 같아요.`,
      };
    }
    return {
      text: `${head} 두 개를 동시에 꺼냈더니 적어도 하나는 ${c1} ${was}. 두 개 모두 ${c1} ${item}일 확률은 얼마인가요?`,
      hints: [
        `‘적어도 하나가 ${c1} ${item}’인 경우를 새로운 전체로 삼으세요.`,
        `두 개를 고르는 모든 경우에서 ‘둘 다 ${c2} ${item}’인 경우를 빼면 조건에 맞는 경우가 나와요.`,
        `조건에 맞는 ${res.tot}가지 가운데 둘 다 ${c1} ${item}인 것은 ${res.fav}가지 → ${ida(fs(res.value))}.`,
      ],
      explanation: `두 개를 고르는 방법 중 적어도 하나가 ${c1} ${item}인 것은 ${res.tot}가지, 둘 다 ${c1} ${item}인 것은 ${res.fav}가지라서 ${ida(ratio(res.fav!, res.tot!, res.value))}.`,
    };
  },
};

const PICK = [
  { pA: frac(1, 2), text: '동전을 던져 앞면이면 A, 뒷면이면 B를 고른 뒤,' },
  { pA: frac(1, 3), text: '주사위를 던져 1 또는 2가 나오면 A, 그 밖의 눈이면 B를 고른 뒤,' },
  { pA: frac(2, 3), text: '주사위를 던져 4 이하가 나오면 A, 5나 6이 나오면 B를 고른 뒤,' },
];

const twoBox: Template = {
  id: 'two-box',
  tier: 2,
  form: 'frac',
  sample(rng) {
    return { r1: 1 + rng.int(5), w1: 1 + rng.int(5), r2: 1 + rng.int(5), w2: 1 + rng.int(5), pick: rng.int(3) };
  },
  compute({ r1, w1, r2, w2, pick }) {
    if (![r1, w1, r2, w2].every((v) => inR(v, 1, 9)) || !inR(pick, 0, 2)) return null;
    const pA = PICK[pick].pA;
    const pB = frac(pA.d - pA.n, pA.d);
    // (상자, 공 번호) 가중 표본공간
    const space: Weighted<{ box: 'A' | 'B'; red: boolean }> = [
      ...range(0, r1 + w1 - 1).map((i) => ({ w: mul(pA, frac(1, r1 + w1)), x: { box: 'A' as const, red: i < r1 } })),
      ...range(0, r2 + w2 - 1).map((i) => ({ w: mul(pB, frac(1, r2 + w2)), x: { box: 'B' as const, red: i < r2 } })),
    ];
    const pRed = wsum(space, (x) => x.red);
    const pARed = wsum(space, (x) => x.red && x.box === 'A');
    const value = div(pARed, pRed)!;
    if (eq(value, pA)) return null; // 두 상자 비율이 같으면 정보가 없다
    return { value };
  },
  render({ r1, w1, r2, w2, pick }, c) {
    const pA = PICK[pick].pA;
    const pB = frac(pA.d - pA.n, pA.d);
    const aRed = mul(pA, frac(r1, r1 + w1));
    const bRed = mul(pB, frac(r2, r2 + w2));
    return {
      text: `상자 A에는 빨간 공 ${r1}개와 흰 공 ${w1}개, 상자 B에는 빨간 공 ${r2}개와 흰 공 ${w2}개가 들어 있습니다. ${PICK[pick].text} 고른 상자에서 공 하나를 꺼냈더니 빨간 공이었습니다. 이 공이 상자 A에서 나왔을 확률은 얼마인가요?`,
      hints: [
        '빨간 공이 나오는 길은 ‘A를 골라 빨강’과 ‘B를 골라 빨강’ 두 갈래예요.',
        '각 갈래의 확률 = (그 상자를 고를 확률) × (그 상자에서 빨간 공이 나올 확률). A 갈래가 전체 빨강에서 차지하는 비율을 구하세요.',
        `A 갈래 ${fs(pA)} × ${r1}/${r1 + w1} = ${fs(aRed)}, B 갈래 ${fs(pB)} × ${r2}/${r2 + w2} = ${fs(bRed)} → ${fs(aRed)} ÷ (${fs(aRed)} + ${fs(bRed)}) = ${ida(fs(c.value))}.`,
      ],
      explanation: `A를 골라 빨간 공이 나올 확률은 ${fs(aRed)}, B를 골라 빨간 공이 나올 확률은 ${ida(fs(bRed))}. 빨간 공이 나왔다는 조건에서 A일 확률은 ${fs(aRed)} ÷ (${fs(aRed)} + ${fs(bRed)}) = ${ida(fs(c.value))}.`,
    };
  },
};

const cardsCond: Template = {
  id: 'cards-cond',
  tier: 2,
  form: 'frac',
  sample(rng) {
    const n = 6 + rng.int(5);
    const mode = rng.int(3);
    return { n, mode, m: mode === 1 ? 3 + rng.int(n - 4) : 0 };
  },
  compute({ n, mode, m }) {
    if (!inR(n, 4, 12) || !inR(mode, 0, 2)) return null;
    const sp = combos(range(1, n), 2);
    const conds: [(p: number[]) => boolean, (p: number[]) => boolean][] = [
      [(p) => (p[0] + p[1]) % 2 === 0, (p) => p[0] % 2 === 1 && p[1] % 2 === 1],
      [(p) => p[0] >= m || p[1] >= m, (p) => p[0] >= m && p[1] >= m],
      [(p) => (p[0] * p[1]) % 2 === 0, (p) => (p[0] + p[1]) % 2 === 0],
    ];
    const r = condProb(sp, ...conds[mode]);
    return r && r.fav > 0 && r.fav < r.tot ? r : null;
  },
  render({ n, mode, m }, r) {
    const head = `1부터 ${n}까지의 수가 하나씩 적힌 카드 ${n}장 가운데 두 장을 동시에 뽑았습니다.`;
    const q = [
      ['두 수의 합이 짝수', '두 수가 모두 홀수'],
      [`적어도 한 장은 ${m} 이상`, `두 장 모두 ${m} 이상`],
      ['두 수의 곱이 짝수', '두 수의 합도 짝수'],
    ][mode];
    const tip = [
      '합이 짝수가 되려면 두 수가 둘 다 홀수이거나 둘 다 짝수여야 해요.',
      `‘적어도 한 장’은 전체에서 ‘두 장 모두 ${m} 미만’을 빼서 세면 편해요.`,
      '곱이 짝수이면서 합도 짝수이려면 두 수가 모두 짝수여야 해요.',
    ][mode];
    return {
      text: `${head} ${q[0]}라는 것을 알았을 때, ${q[1]}일 확률은 얼마인가요?`,
      hints: [
        `두 장을 고르는 ${(n * (n - 1)) / 2}가지 가운데 ‘${q[0]}’인 경우만 남기세요.`,
        tip,
        `조건에 맞는 ${r.tot}가지 중 ‘${q[1]}’인 것은 ${r.fav}가지 → ${ida(fs(r.value))}.`,
      ],
      explanation: `‘${q[0]}’인 뽑기는 ${r.tot}가지이고 그중 ‘${q[1]}’인 것은 ${r.fav}가지라서 ${ida(ratio(r.fav!, r.tot!, r.value))}. ${tip}`,
    };
  },
};

export const TIER2: Template[] = [diceCond, coinCond, bagCond, twoBox, cardsCond];
