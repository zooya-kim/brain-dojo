/** 라운드 4: 직관과 어긋나는 문제 (몬티 홀 변형, 특정 정보가 붙은 남녀 문제, 기저율 등) */
import { div, frac, mul } from '../../../core/fraction';
import { josa, josaRo } from '../../../core/korean';
import { combos, condProb, countProb, fs, pct, range, tuples, type Weighted, wsum  } from './enumerate';
import { ida } from './tpl1';
import type { Calc, Template } from './types';

const inR = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;

/** 몬티 홀: 내가 0번 문을 고른다. 진행자가 k개를 연 뒤 닫힌 다른 문 하나로 무작위로 바꾼다 */
function monty(n: number, k: number, knows: boolean): Calc | null {
  if (!inR(n, 3, 8) || !inR(k, 1, n - 2)) return null;
  const space: Weighted<{ win: boolean; shown: boolean }> = [];
  for (let car = 0; car < n; car++) {
    const pCar = frac(1, n);
    // 아는 진행자는 상품·내 문이 아닌 문 중에서, 모르는 진행자는 내 문이 아닌 문 중에서 연다
    const pool = range(1, n - 1).filter((d) => !knows || d !== car);
    const opens = combos(pool, k);
    for (const open of opens) {
      const pOpen = mul(pCar, frac(1, opens.length));
      const rest = range(1, n - 1).filter((d) => !open.includes(d));
      for (const sw of rest) space.push({ w: mul(pOpen, frac(1, rest.length)), x: { win: sw === car, shown: !open.includes(car) } });
    }
  }
  const pShown = wsum(space, (x) => x.shown);
  const value = div(wsum(space, (x) => x.shown && x.win), pShown)!;
  return { value, aux: { rest: n - 1 - k } };
}

const montyKnows: Template = {
  id: 'monty',
  tier: 4,
  form: 'frac',
  sample(rng) {
    const n = 3 + rng.int(4);
    return { n, k: 1 + rng.int(n - 2) };
  },
  compute: ({ n, k }) => monty(n, k, true),
  render({ n, k }, c, rng) {
    const rest = n - 1 - k;
    const theme = rng.int(2);
    const text =
      theme === 0
        ? `문이 ${n}개 있고, 그중 하나 뒤에만 상품이 있습니다. 당신이 문 하나를 고르자, 상품이 어디 있는지 아는 진행자가 당신이 고르지 않은 문 가운데 꽝인 문 ${k}개를 열어 보여 줍니다. 당신이 처음 고른 문을 버리고, 아직 닫혀 있는 다른 문 ${rest === 1 ? '하나로' : `${rest}개 가운데 하나를 무작위로 골라`} 바꾸면 상품을 받을 확률은 얼마인가요?`
        : `컵 ${n}개 중 하나에만 구슬이 숨어 있습니다. 당신이 컵 하나를 짚자, 구슬 위치를 아는 마술사가 나머지 컵 가운데 빈 컵 ${k}개를 들어 보입니다. 당신이 짚은 컵 대신 ${rest === 1 ? '남은 다른 컵' : `남은 다른 컵 ${rest}개 중 하나를 무작위로 골라`} 바꾸면 구슬을 찾을 확률은 얼마인가요?`;
    return {
      text,
      hints: [
        `처음 고른 것이 맞을 확률은 ${josa(`1/${n}`, '이고', '고')}, 위치를 아는 사람이 꽝을 보여 준다고 이 값이 바뀌지는 않아요.`,
        `그러면 정답이 ‘내가 고르지 않은 쪽’에 있을 확률 ${josa(`${n - 1}/${n}`, '이', '가')} 아직 닫힌 다른 ${rest}개에 고르게 나뉘어요.`,
        `${n - 1}/${n} × 1/${rest} = ${ida(fs(c.value))}. 그대로 두면 ${josa(`1/${n}`, '이라', '라')} 바꾸는 쪽이 유리해요.`,
      ],
      explanation: `처음 선택이 맞을 확률 ${josa(`1/${n}`, '은', '는')} 그대로이고, 나머지 ${josa(`${n - 1}/${n}`, '이', '가')} 닫힌 다른 ${rest}개에 나뉘어 바꿨을 때 ${ida(fs(c.value))}. 위치를 아는 쪽이 ‘꽝만’ 골라 보여 준다는 점이 정보를 줍니다.`,
    };
  },
};

const montyBlind: Template = {
  id: 'monty-blind',
  tier: 4,
  form: 'frac',
  sample(rng) {
    const n = 3 + rng.int(4);
    return { n, k: 1 + rng.int(n - 2) };
  },
  compute: ({ n, k }) => monty(n, k, false),
  render({ n, k }, c) {
    const rest = n - 1 - k;
    return {
      text: `문이 ${n}개 있고 그중 하나 뒤에만 상품이 있습니다. 당신이 문 하나를 고른 뒤, 상품 위치를 **모르는** 진행자가 당신이 고르지 않은 문 가운데 ${k}개를 아무렇게나 열었는데, 우연히 ${k === 1 ? '' : '모두 '}꽝이었습니다. 이제 처음 고른 문을 버리고 닫힌 다른 문 ${rest === 1 ? '하나로' : `${rest}개 가운데 하나를 무작위로 골라`} 바꾸면 상품을 받을 확률은 얼마인가요?`,
      hints: [
        '진행자가 모르고 열었다면 ‘우연히 꽝이 나왔다’는 사실은 조건이에요. 조건부확률로 계산하세요.',
        `상품 위치 ${n}가지마다, 진행자가 연 ${k === 1 ? '문이 꽝일' : `${k}개가 모두 꽝일`} 확률을 구해 보세요. 내 문에 상품이 있으면 꽝일 수밖에 없지만, 아니면 상품 문을 피해야 해요.`,
        `조건을 붙이면 닫힌 문 ${n - k}개(내 문 포함)가 모두 같은 확률이 되어, 바꿨을 때 ${ida(fs(c.value))}. 아는 진행자와 달리 바꿔도 이득이 없어요.`,
      ],
      explanation: `진행자가 모르고 열어 우연히 꽝만 나왔다면, 닫힌 ${n - k}개 문이 모두 똑같이 1/${n - k}의 확률을 가져요. 그래서 바꿔서 이길 확률도 ${ida(fs(c.value))}. 같은 장면이라도 진행자가 알고 열었는지에 따라 답이 달라집니다.`,
    };
  },
};

const DAYS = ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일'];
const MONTHS = range(1, 12).map((m) => `${m}월`);
const SEASONS = ['봄', '여름', '가을', '겨울'];

const boyGirl: Template = {
  id: 'boy-girl',
  tier: 4,
  form: 'frac',
  sample(rng) {
    return { m: rng.pick([0, 1, 4, 7, 12]), ask: rng.int(2) };
  },
  compute({ m, ask }) {
    if (![0, 1, 4, 7, 12].includes(m) || !inR(ask, 0, 1)) return null;
    // 아이 = [성별(1 남, 2 여), 속성(1..mm)], 속성 1 이 알려진 값
    const mm = Math.max(m, 1);
    const kids = tuples(2, 1).flatMap(([g]) => range(1, mm).map((a) => [g, a]));
    const fam = kids.flatMap((x) => kids.map((y) => [x, y]));
    const known = (k: number[]) => k[0] === 1 && k[1] === 1;
    const cond = m === 0 ? (f: number[][]) => f[0][0] === 1 : (f: number[][]) => known(f[0]) || known(f[1]);
    const ev = ask === 0 ? (f: number[][]) => f[0][0] === 1 && f[1][0] === 1 : (f: number[][]) => f[0][0] === 2 || f[1][0] === 2;
    return condProb(fam, cond, ev);
  },
  render({ m, ask }, c, rng) {
    const what =
      m === 0 ? '첫째가 남자아이' : m === 1 ? '적어도 한 명은 남자아이' : m === 7 ? `적어도 한 명은 ${rng.pick(DAYS)}에 태어난 남자아이` : m === 12 ? `적어도 한 명은 ${rng.pick(MONTHS)}에 태어난 남자아이` : `적어도 한 명은 ${rng.pick(SEASONS)}에 태어난 남자아이`;
    const attr = m === 7 ? '요일' : m === 12 ? '태어난 달' : m === 4 ? '계절' : '';
    const q = ask === 0 ? '두 아이가 모두 남자아이일' : '여자아이가 적어도 한 명 있을';
    const assume = `남자아이와 여자아이가 태어날 확률은 같고${attr ? `, ${josa(attr, '은', '는')} 모두 같은 확률이라고 합니다` : '고 합니다'}.`;
    const per = m <= 1 ? 2 : 2 * m;
    return {
      text: `어느 집에 아이가 둘 있습니다. ‘${what}’라는 사실만 알 때, ${q} 확률은 얼마인가요? (${assume})`,
      hints: [
        m <= 1
          ? `두 아이를 (첫째, 둘째)로 적으면 남남·남여·여남·여여 4가지예요.`
          : `아이 한 명을 (성별, ${attr})로 나타내면 ${per}가지, 두 아이는 ${per}×${per} = ${per * per}가지예요.`,
        m <= 1
          ? `‘${what}’에 맞는 경우만 남기세요. 남여와 여남은 서로 다른 경우예요.`
          : `조건에 맞는 경우: 첫째가 그 아이인 경우 + 둘째가 그 아이인 경우 − 둘 다 그런 경우(겹침).`,
        `조건에 맞는 ${c.tot}가지 중 ${c.fav}가지 → ${ida(fs(c.value))}.`,
      ],
      explanation:
        m <= 1
          ? `조건에 맞는 경우는 ${c.tot}가지이고 그중 ${c.fav}가지가 해당해 ${ida(fs(c.value))}. ‘누가’ 남자인지 정해졌는지에 따라 답이 달라져요.`
          : `조건에 맞는 경우는 ${c.tot}가지, 그중 ${c.fav}가지가 해당해 ${ida(fs(c.value))}. 상관없어 보이는 ${attr} 정보가 ‘적어도 한 명’을 거의 ‘그 아이 한 명’으로 바꿔 놓아 답이 1/2 쪽으로 다가가요.`,
    };
  },
};

const CARD_COLORS: [string, string][] = [['빨간', '흰'], ['검은', '흰'], ['파란', '노란']];

const cards3: Template = {
  id: 'two-sided-cards',
  tier: 4,
  form: 'frac',
  sample(rng) {
    return { rr: 1 + rng.int(3), ww: rng.int(3), rw: 1 + rng.int(3) };
  },
  compute({ rr, ww, rw }) {
    if (!inR(rr, 1, 5) || !inR(ww, 0, 5) || !inR(rw, 1, 5)) return null;
    // 카드의 각 면 = [위 색, 아래 색]. 카드·면을 고르는 모든 경우가 같은 확률
    const sides: [number, number][] = [];
    for (let i = 0; i < rr; i++) sides.push([1, 1], [1, 1]);
    for (let i = 0; i < ww; i++) sides.push([2, 2], [2, 2]);
    for (let i = 0; i < rw; i++) sides.push([1, 2], [2, 1]);
    return condProb(sides, (s) => s[0] === 1, (s) => s[1] === 1);
  },
  render({ rr, ww, rw }, c, rng) {
    const [a, b] = rng.pick(CARD_COLORS);
    const list = [`양면이 모두 ${a} 카드 ${rr}장`, ww ? `양면이 모두 ${b} 카드 ${ww}장` : '', `한 면은 ${a}색, 다른 면은 ${b}색인 카드 ${rw}장`].filter(Boolean).join(', ');
    return {
      text: `상자에 ${list}이 들어 있습니다. 한 장을 무작위로 꺼내 아무 면이나 위로 오게 놓았더니 ${a} 면이 보였습니다. 아래 면도 ${a}색일 확률은 얼마인가요?`,
      hints: [
        '카드가 아니라 ‘보이는 면’을 하나씩 세어 보세요. 면 하나하나가 같은 확률로 위에 올 수 있어요.',
        `${a} 면은 양면 ${a} 카드에 2개씩, 섞인 카드에 1개씩 있어요.`,
        `${a} 면 ${c.tot}개 가운데 뒤도 ${a}색인 면은 ${c.fav}개 → ${ida(fs(c.value))}.`,
      ],
      explanation: `${a} 면은 모두 ${c.tot}개이고, 그중 뒷면도 ${a}색인 면이 ${c.fav}개라서 ${ida(fs(c.value))}. ‘카드 종류가 몇 가지 남았나’로 세면 틀리기 쉬워요.`,
    };
  },
};

const THEMES = [
  { pop: '사람', u: '명', sick: '병에 걸린 사람', healthy: '건강한 사람', test: '검사', pos: '양성', intro: (s: number) => `어떤 병은 1000명 중 ${s}명꼴로 걸립니다.` },
  { pop: '가방', u: '개', sick: '금지 물품이 든 가방', healthy: '문제없는 가방', test: '검색대', pos: '경보', intro: (s: number) => `공항에서 가방 1000개 중 ${s}개꼴로 금지 물품이 들어 있습니다.` },
  { pop: '메일', u: '통', sick: '스팸 메일', healthy: '정상 메일', test: '필터', pos: '스팸 판정', intro: (s: number) => `받은 메일 1000통 중 ${s}통꼴이 스팸입니다.` },
];

const baseRate: Template = {
  id: 'base-rate',
  tier: 4,
  form: 'frac',
  sample(rng) {
    return { s: rng.pick([10, 20, 40, 50]), sens: rng.pick([80, 90, 95, 100]), fpr: rng.pick([2, 5, 10]) };
  },
  compute({ s, sens, fpr }) {
    if (!inR(s, 1, 500) || !inR(sens, 1, 100) || !inR(fpr, 1, 50)) return null;
    // 1000개를 (진짜 여부, 판정) 네 무리로 나눈 가중 표본공간
    const space: Weighted<{ bad: boolean; pos: boolean }> = [
      { w: frac(s * sens, 1000 * 100), x: { bad: true, pos: true } },
      { w: frac(s * (100 - sens), 1000 * 100), x: { bad: true, pos: false } },
      { w: frac((1000 - s) * fpr, 1000 * 100), x: { bad: false, pos: true } },
      { w: frac((1000 - s) * (100 - fpr), 1000 * 100), x: { bad: false, pos: false } },
    ];
    const tp = (s * sens) / 100;
    const fp = ((1000 - s) * fpr) / 100;
    if (!Number.isInteger(tp) || !Number.isInteger(fp)) return null;
    return { value: div(wsum(space, (x) => x.bad && x.pos), wsum(space, (x) => x.pos))!, aux: { tp, fp } };
  },
  render({ s, sens, fpr }, c, rng) {
    const t = rng.pick(THEMES);
    const { tp, fp } = c.aux!;
    return {
      text: `${t.intro(s)} ${josa(t.test, '은', '는')} ${t.sick}의 ${sens}%를 ${josaRo(t.pos)} 잡아내지만, ${t.healthy}도 ${fpr}%는 잘못 ${josaRo(t.pos)} 나옵니다. 무작위로 고른 ${t.pop} ${t.u === '명' ? '한 명에게서' : t.u === '개' ? '하나에서' : '한 통에서'} ${josa(t.pos, '이', '가')} 나왔을 때, 실제로 ${t.sick}일 확률은 얼마인가요?`,
      hints: [
        `${t.pop} 1000${t.u}${t.u === '명' ? '이' : '가'} 있다고 놓고, ‘진짜이면서 ${t.pos}’인 무리와 ‘아닌데 ${t.pos}’인 무리의 크기를 구해 보세요.`,
        `${josa(t.healthy, '이', '가')} 훨씬 많아서, 작은 비율(${fpr}%)이라도 잘못된 ${t.pos} 수가 커요.`,
        `진짜 ${t.pos} ${tp}${t.u}, 잘못된 ${t.pos} ${fp}${t.u} → ${tp}/(${tp} + ${fp}) = ${ida(fs(c.value))} (약 ${pct(c.value)}).`,
      ],
      explanation: `1000${t.u} 중 진짜 ${josa(t.pos, '은', '는')} ${s} × ${sens}% = ${tp}${t.u}, 잘못된 ${josa(t.pos, '은', '는')} ${1000 - s} × ${fpr}% = ${ida(`${fp}${t.u}`)}. 그래서 ${t.pos} 가운데 진짜는 ${tp}/${tp + fp} = ${fs(c.value)}, 약 ${pct(c.value)}밖에 되지 않아요.`,
    };
  },
};

const birthday: Template = {
  id: 'birthday',
  tier: 4,
  form: 'frac',
  sample(rng) {
    const m = rng.pick([7, 12]);
    return { m, n: m === 7 ? 3 + rng.int(3) : 3 + rng.int(2) };
  },
  compute({ m, n }) {
    if (![7, 12].includes(m) || !inR(n, 2, m === 7 ? 5 : 4)) return null;
    const r = countProb(tuples(m, n), (t) => new Set(t).size < t.length);
    return { ...r, aux: { none: r.tot - r.fav } };
  },
  render({ m, n }, c) {
    const what = m === 7 ? '태어난 요일' : '태어난 달';
    const prod = range(m - n + 1, m).reverse().join('×');
    return {
      text: `${n}명이 모였습니다. ${josa(what, '이', '가')} 모두 같은 확률이라고 할 때, ${josa(what, '이', '가')} 같은 사람이 적어도 두 명 있을 확률은 얼마인가요?`,
      hints: [
        `반대 경우 ‘${n}명의 ${josa(what, '이', '가')} 모두 다름’을 먼저 구하세요.`,
        `첫 사람은 아무 ${m === 7 ? '요일' : '달'}이나, 다음 사람은 앞사람과 다른 ${m - 1}가지, 그다음은 ${m - 2}가지…로 세고 전체 ${m}^${n}가지로 나눠요.`,
        `모두 다를 확률 ${prod}/${m}^${n} = ${fs(frac(c.aux!.none, c.tot))}, 그래서 1 − 이것 = ${ida(fs(c.value))} (약 ${pct(c.value)}).`,
      ],
      explanation: `${n}명의 ${josa(what, '이', '가')} 모두 다를 경우는 ${prod} = ${c.aux!.none}가지(전체 ${c.tot}가지)라서, 겹칠 확률은 1 − ${c.aux!.none}/${c.tot} = ${fs(c.value)}, 약 ${pct(c.value)}예요. 사람 수가 적어 보여도 짝은 금방 생겨요.`,
    };
  },
};

export const TIER4: Template[] = [montyKnows, montyBlind, boyGirl, cards3, baseRate, birthday];
