/** 라운드 3: 기댓값·여사건 */
import { add, type Frac, frac, isInt, sub } from '../../../core/fraction';
import { josa, josaRo } from '../../../core/korean';
import { combos, countProb, fs, KN, perms, range, tuples  } from './enumerate';
import { gridPaths, ida } from './tpl1';
import type { Template } from './types';

const inR = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;
const COLORS: [string, string][] = [['빨간', '파란'], ['흰', '검은'], ['노란', '초록']];
const ITEMS = ['공', '구슬', '사탕'];

/** 같은 확률 결과 목록에서 값의 분포와 기댓값 */
function dist(vals: number[]): { value: Frac; counts: Map<number, number>; tot: number; sum: number } {
  const counts = new Map<number, number>();
  let sum = 0;
  for (const v of vals) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
    sum += v;
  }
  return { value: frac(sum, vals.length), counts, tot: vals.length, sum };
}

const evDice: Template = {
  id: 'ev-dice',
  tier: 3,
  form: 'frac',
  sample(rng) {
    const stat = rng.int(3);
    return { stat, n: stat === 2 ? 2 : 2 + rng.int(2) };
  },
  compute({ stat, n }) {
    if (!inR(stat, 0, 2) || !inR(n, 2, 3) || (stat === 2 && n !== 2)) return null;
    const d = dist(tuples(6, n).map((t) => (stat === 0 ? Math.max(...t) : stat === 1 ? Math.min(...t) : Math.abs(t[0] - t[1]))));
    return { value: d.value, tot: d.tot, aux: { sum: d.sum } };
  },
  render({ stat, n }, c) {
    const what = ['가장 큰 수', '가장 작은 수', '두 눈의 차(큰 수 − 작은 수)'][stat];
    const vals = tuples(6, n).map((t) => (stat === 0 ? Math.max(...t) : stat === 1 ? Math.min(...t) : Math.abs(t[0] - t[1])));
    const d = dist(vals);
    const table = [...d.counts.entries()].sort((a, b) => a[0] - b[0]).map(([v, k]) => `${v}→${k}가지`).join(', ');
    return {
      text: `주사위 ${KN[n]} 개를 동시에 던져 ${stat === 2 ? '' : '나온 눈 가운데 '}${what}를 X라고 합니다. X의 기댓값(평균)을 구하세요.`,
      hints: [
        stat === 2
          ? 'X가 될 수 있는 값(0~5)마다 그 값이 나오는 순서쌍의 수를 세어 보세요.'
          : `X가 될 수 있는 값(1~6)마다 경우의 수를 세어 보세요. ${stat === 0 ? `‘X ≤ k’인 경우는 k를 ${n}번 곱한 수예요.` : `‘X ≥ k’인 경우는 (7 − k)를 ${n}번 곱한 수예요.`}`,
        `기댓값 = Σ (값 × 그 값이 나올 확률). 전체 ${c.tot}가지로 나누기 전에 ‘값 × 경우의 수’를 먼저 더하면 편해요.`,
        `${table}. 값 × 경우의 수를 더하면 ${c.aux!.sum}, ${c.aux!.sum}/${c.tot} = ${ida(fs(c.value))}.`,
      ],
      explanation: `X의 분포는 ${table}(전체 ${c.tot}가지)예요. 값 × 경우의 수를 모두 더한 ${josa(String(c.aux!.sum), '을', '를')} ${josaRo(String(c.tot))} 나눈 ${josa(fs(c.value), '이', '가')} 기댓값이에요.`,
    };
  },
};

const atLeast: Template = {
  id: 'at-least',
  tier: 3,
  form: 'frac',
  sample(rng) {
    const kind = rng.int(2);
    return kind === 0 ? { kind, n: 2 + rng.int(3), s: 1 + rng.int(2) } : { kind, n: 3 + rng.int(2), s: 3 + rng.int(3) };
  },
  compute({ kind, n, s }) {
    if (!inR(kind, 0, 1) || !inR(n, 2, 5)) return null;
    if (kind === 0 && !inR(s, 1, 2)) return null;
    if (kind === 1 && !inR(s, 2, 5)) return null;
    // kind 0: 주사위 n 번, 성공 = 눈이 (7−s) 이상 / kind 1: s지선다 n 문제, 정답 = 보기 1
    const r = kind === 0 ? countProb(tuples(6, n), (t) => t.some((x) => x >= 7 - s)) : countProb(tuples(s, n), (t) => t.some((x) => x === 1));
    return { ...r, aux: { none: r.tot - r.fav } };
  },
  render({ kind, n, s }, c) {
    const m = kind === 0 ? 6 : s;
    const q = kind === 0 ? frac(6 - s, 6) : frac(s - 1, s);
    const text =
      kind === 0
        ? `주사위 하나를 ${n}번 던질 때, ${s === 1 ? '6의 눈이' : '5 이상의 눈이'} 적어도 한 번 나올 확률을 구하세요.`
        : `${s}지선다 문제 ${n}개의 답을 모두 아무렇게나 찍었습니다. 적어도 한 문제를 맞힐 확률은 얼마인가요?`;
    return {
      text,
      hints: [
        '‘적어도 한 번’은 반대 경우(한 번도 안 나옴)를 먼저 구하는 것이 빨라요.',
        `한 번에 ${kind === 0 ? '나오지 않을' : '틀릴'} 확률은 ${josa(fs(q), '이고', '고')}, ${n}번 모두 그럴 확률은 이것을 ${n}번 곱한 값이에요.`,
        `한 번도 없는 경우 ${c.aux!.none}/${c.tot}, 그래서 1 − ${c.aux!.none}/${c.tot} = ${ida(fs(c.value))}.`,
      ],
      explanation: `모든 경우 ${m}^${n} = ${c.tot}가지 중 한 번도 ${kind === 0 ? '나오지 않는' : '맞히지 못하는'} 경우는 ${c.aux!.none}가지예요. 여사건을 빼면 1 − ${c.aux!.none}/${c.tot} = ${ida(fs(c.value))}.`,
    };
  },
};

const evDraws: Template = {
  id: 'ev-draws',
  tier: 3,
  form: 'frac',
  sample(rng) {
    const r = 1 + rng.int(3);
    const b = 2 + rng.int(3);
    return r + b <= 7 ? { r, b } : null;
  },
  compute({ r, b }) {
    if (!inR(r, 1, 4) || !inR(b, 1, 6) || r + b > 7) return null;
    // 번호 붙인 공의 모든 순서 (같은 확률). 0..r-1 이 찾는 색
    const firsts = perms(range(0, r + b - 1)).map((p) => p.findIndex((x) => x < r) + 1);
    const d = dist(firsts);
    return { value: d.value, tot: d.tot, aux: Object.fromEntries([...d.counts.entries()].map(([k, v]) => [`p${k}`, v])) };
  },
  render({ r, b }, c, rng) {
    const ks = range(1, b + 1).filter((k) => c.aux![`p${k}`]);
    const probs = ks.map((k) => `${k}번째 ${fs(frac(c.aux![`p${k}`], c.tot))}`).join(', ');
    const keys = r === 1 && rng.int(2) === 1;
    const [c1, c2] = rng.pick(COLORS);
    const item = rng.pick(ITEMS);
    const text = keys
      ? `열쇠 ${b + 1}개 가운데 문에 맞는 열쇠는 하나뿐입니다. 아무 열쇠나 하나씩 꽂아 보되, 안 맞은 열쇠는 다시 쓰지 않습니다. 문이 열릴 때까지 꽂아 보는 횟수의 기댓값을 구하세요.`
      : `주머니에 ${c1} ${item} ${r}개와 ${c2} ${item} ${b}개가 들어 있습니다. ${c1} ${josa(item, '이', '가')} 처음 나올 때까지 하나씩 꺼내고, 꺼낸 것은 다시 넣지 않습니다. 꺼내는 횟수의 기댓값을 구하세요.`;
    const hit = keys ? '맞는 열쇠' : `${c1} ${item}`;
    return {
      text,
      hints: [
        `${josa(hit, '이', '가')} k번째에 처음 나올 확률을 k = 1, 2, …마다 구해 보세요.`,
        `k번째에 처음 나오려면 앞의 k − 1번은 모두 ${keys ? '안 맞는 열쇠' : `${c2} ${item}`}이고 k번째가 ${josa(hit, '이어야', '여야')} 해요. 기댓값 = Σ k × (그 확률).`,
        `${probs} → 기댓값 = ${ida(fs(c.value))}.`,
      ],
      explanation: `처음 나오는 순서별 확률은 ${probs}이고, k × 확률을 모두 더하면 ${ida(fs(c.value))}. (일반적으로 전체 개수 + 1을 찾는 것의 개수 + 1로 나눈 값과 같아요.)`,
    };
  },
};

const lottery: Template = {
  id: 'lottery',
  tier: 3,
  form: 'frac',
  sample(rng) {
    return { n: 7 + rng.int(6), k: 2 + rng.int(2), m: 2 + rng.int(2) };
  },
  compute({ n, k, m }) {
    if (!inR(n, 5, 14) || !inR(k, 1, 4) || !inR(m, 1, 4) || k + m > n) return null;
    const r = countProb(combos(range(1, n), k), (draw) => draw.some((x) => x <= m));
    return { ...r, aux: { none: r.tot - r.fav } };
  },
  render({ n, k, m }, c) {
    return {
      text: `1부터 ${n}까지의 번호 가운데 ${k}개가 당첨 번호로 무작위로 뽑힙니다. 미리 번호 ${m}개를 골라 두었을 때, 당첨 번호와 하나라도 겹칠 확률은 얼마인가요?`,
      hints: [
        '‘하나라도 겹침’의 반대는 ‘하나도 안 겹침’이에요.',
        `하나도 안 겹치려면 당첨 번호 ${k}개가 모두 내가 고르지 않은 ${n - m}개 안에서 나와야 해요.`,
        `당첨 번호를 뽑는 ${c.tot}가지 중 안 겹치는 것은 ${c.aux!.none}가지 → 1 − ${c.aux!.none}/${c.tot} = ${ida(fs(c.value))}.`,
      ],
      explanation: `당첨 번호 조합 ${c.tot}가지 가운데 내 번호와 하나도 안 겹치는 것은 (고르지 않은 ${n - m}개에서 ${k}개) ${c.aux!.none}가지라서, 겹칠 확률은 1 − ${c.aux!.none}/${c.tot} = ${ida(fs(c.value))}.`,
    };
  },
};

const evGame: Template = {
  id: 'ev-game',
  tier: 3,
  form: 'int',
  unit: '원',
  sample(rng) {
    const mode = rng.int(2);
    const a = 100 * (6 + rng.int(25));
    const b = 100 * (3 + rng.int(15));
    const fee = 100 * (2 + rng.int(8));
    return { mode, a, b, fee };
  },
  compute({ mode, a, b, fee }) {
    if (!inR(mode, 0, 1) || ![a, b, fee].every((v) => inR(v, 0, 100000))) return null;
    const outcomes = mode === 0 ? tuples(6, 1) : tuples(6, 2);
    const prize = (t: number[]) => (mode === 0 ? (t[0] === 6 ? a : t[0] === 5 ? b : 0) : t[0] === t[1] ? a : t[0] + t[1] === 7 ? b : 0);
    const exp = outcomes.reduce((s, t) => add(s, frac(prize(t), outcomes.length)), frac(0));
    const value = sub(exp, frac(fee));
    if (!isInt(value) || value.n === 0) return null;
    return { value, tot: outcomes.length, aux: { exp: exp.n } };
  },
  render({ mode, a, b, fee }, c) {
    const rule = mode === 0 ? `주사위 하나를 던져 6이 나오면 ${a}원, 5가 나오면 ${b}원을 받고, 나머지 눈이면 아무것도 받지 못합니다.` : `주사위 두 개를 던져 두 눈이 같으면 ${a}원, 두 눈의 합이 7이면 ${b}원을 받고, 그 밖에는 아무것도 받지 못합니다.`;
    const pa = mode === 0 ? '1/6' : '6/36';
    const pb = mode === 0 ? '1/6' : '6/36';
    return {
      text: `참가비 ${fee}원을 내고 하는 놀이가 있습니다. ${rule} 한 판 할 때 얻는 이익(받는 돈 − 참가비)의 기댓값은 몇 원인가요? 손해이면 음수로 답하세요.`,
      hints: [
        '받는 돈의 기댓값부터 구하고, 마지막에 참가비를 빼세요.',
        `각 상금 × 그 상금을 받을 확률을 더하세요. ${a}원을 받을 확률은 ${pa}, ${b}원을 받을 확률은 ${ida(pb)}.`,
        `받는 돈의 기댓값 ${a} × ${pa} + ${b} × ${pb} = ${c.aux!.exp}원, 여기서 참가비 ${fee}원을 빼면 ${c.value.n}원이에요.`,
      ],
      explanation: `받는 돈의 기댓값은 ${c.aux!.exp}원이고 참가비가 ${fee}원이라 한 판의 이익 기댓값은 ${c.value.n}원이에요.${c.value.n < 0 ? ' 오래 할수록 평균적으로 손해예요.' : ''}`,
    };
  },
};

const routesAvoid: Template = {
  id: 'routes-avoid',
  tier: 3,
  form: 'int',
  sample(rng) {
    const w = 3 + rng.int(2);
    const h = 2 + rng.int(2);
    return { w, h, bx: 1 + rng.int(w - 1), by: rng.int(h + 1) };
  },
  compute({ w, h, bx, by }) {
    if (!inR(w, 2, 5) || !inR(h, 2, 5) || !inR(bx, 0, w) || !inR(by, 0, h)) return null;
    if ((bx === 0 && by === 0) || (bx === w && by === h)) return null;
    const ps = gridPaths(w, h);
    const fav = ps.filter((p) => !p.some(([x, y]) => x === bx && y === by)).length;
    const a = gridPaths(bx, by).length;
    const b = gridPaths(w - bx, h - by).length;
    return { value: frac(fav), fav, tot: ps.length, aux: { a, b } };
  },
  render({ w, h, bx, by }, c) {
    return {
      text: '그림과 같은 바둑판 모양의 길에서 X 지점은 공사 중이라 지나갈 수 없습니다. A에서 B까지 가장 짧은 길로 가는 방법은 모두 몇 가지인가요?',
      hints: [
        '전체 최단 경로 수에서 X를 지나는 경로 수를 빼면 빨라요 (여사건).',
        'X를 지나는 경로 수 = (A에서 X까지) × (X에서 B까지).',
        `전체 ${c.tot}가지, X를 지나는 것 ${c.aux!.a} × ${c.aux!.b} = ${c.aux!.a * c.aux!.b}가지 → ${c.tot} − ${c.aux!.a * c.aux!.b} = ${c.fav}가지.`,
      ],
      explanation: `가장 짧은 길은 모두 ${c.tot}가지이고, 그중 X를 지나는 길이 ${c.aux!.a} × ${c.aux!.b} = ${c.aux!.a * c.aux!.b}가지라서 ${c.fav}가지만 남아요.`,
      figure: { kind: 'grid', w, h, block: [bx, by] },
    };
  },
};

export const TIER3: Template[] = [evDice, atLeast, evDraws, lottery, evGame, routesAvoid];
