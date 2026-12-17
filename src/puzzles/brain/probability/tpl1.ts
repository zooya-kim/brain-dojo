/** 라운드 1: 단순 경우의 수 (같은 확률 표본공간을 그대로 센다) */
import { frac } from '../../../core/fraction';
import { josa, josaRo } from '../../../core/korean';
import { combos, countProb, KN, NAMES, orderedPairs, perms, range, tuples , ratio } from './enumerate';
import type { Template } from './types';

export const ida = (s: string | number) => josa(String(s), '이에요', '예요');
export const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
const inR = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;

const diceSum: Template = {
  id: 'dice-sum',
  tier: 1,
  form: 'frac',
  sample(rng) {
    const n = rng.int(3) === 0 ? 3 : 2;
    const mode = rng.int(3);
    const k = n === 2 ? [3 + rng.int(9), 8 + rng.int(4), 3 + rng.int(4)][mode] : [5 + rng.int(5), 14 + rng.int(3), 4 + rng.int(3)][mode];
    return { n, mode, k };
  },
  compute({ n, mode, k }) {
    if (!inR(n, 2, 3) || !inR(mode, 0, 2) || !inR(k, 2, 18)) return null;
    const r = countProb(tuples(6, n), (t) => {
      const s = t.reduce((a, b) => a + b, 0);
      return mode === 0 ? s === k : mode === 1 ? s >= k : s <= k;
    });
    return r.fav ? r : null;
  },
  render({ n, mode, k }, c, rng) {
    const cond = mode === 0 ? `눈의 합이 ${josa(String(k), '이', '가')} 될` : mode === 1 ? `눈의 합이 ${k} 이상일` : `눈의 합이 ${k} 이하일`;
    const short = mode === 0 ? `합이 ${k}` : mode === 1 ? `합이 ${k} 이상` : `합이 ${k} 이하`;
    const text = rng.int(2)
      ? `주사위 ${KN[n]} 개를 동시에 던집니다. ${cond} 확률을 구하세요.`
      : `주사위 하나를 ${KN[n]} 번 던져 나온 눈을 모두 더합니다. ${cond} 확률은 얼마인가요?`;
    const all = tuples(6, n).filter((t) => {
      const s = t.reduce((a, b) => a + b, 0);
      return mode === 0 ? s === k : mode === 1 ? s >= k : s <= k;
    });
    const list = all.length <= 8 ? `(${all.map((t) => t.join(', ')).join('), (')})의 ` : '';
    return {
      text,
      hints: [
        `주사위 ${KN[n]} 개의 눈을 순서대로 적으면 모든 경우는 ${Array(n).fill(6).join('×')} = ${c.tot}가지이고, 모두 같은 확률이에요.`,
        `${short}인 경우를 빠짐없이 세어 보세요. (1, 3)과 (3, 1)처럼 순서가 다르면 다른 경우예요.`,
        `조건에 맞는 경우는 ${c.fav}가지라서 확률은 ${ida(ratio(c.fav!, c.tot!, c.value))}.`,
      ],
      explanation: `${short}인 경우는 ${list}${c.fav}가지이고 전체는 ${c.tot}가지라서 확률은 ${ida(ratio(c.fav!, c.tot!, c.value))}.`,
    };
  },
};

const coins: Template = {
  id: 'coins',
  tier: 1,
  form: 'frac',
  sample(rng) {
    const n = 3 + rng.int(3);
    const mode = rng.int(2);
    const k = mode === 0 ? 1 + rng.int(n - 1) : 2 + rng.int(n - 2);
    return { n, mode, k };
  },
  compute({ n, mode, k }) {
    if (!inR(n, 2, 6) || !inR(mode, 0, 1) || !inR(k, 1, n)) return null;
    return countProb(tuples(2, n), (t) => {
      const h = t.filter((x) => x === 1).length;
      return mode === 0 ? h === k : h >= k;
    });
  },
  render({ n, mode, k }, c, rng) {
    const many = mode === 0 ? `정확히 ${k}` : `${k}`;
    const tail = mode === 0 ? '' : ' 이상';
    const v = rng.int(2);
    const text = v
      ? `동전 ${KN[n]} 개를 동시에 던질 때, 앞면이 ${many}개${tail} 나올 확률을 구하세요.`
      : `동전 하나를 ${KN[n]} 번 던질 때, 앞면이 ${many}번${tail} 나올 확률을 구하세요.`;
    return {
      text,
      hints: [
        `동전마다 앞·뒤 2가지이니 모든 경우는 2를 ${n}번 곱한 ${c.tot}가지예요.`,
        mode === 0
          ? `${n}개(번) 가운데 앞면이 나올 자리 ${k}곳을 고르는 방법의 수를 세어 보세요.`
          : `앞면이 ${range(k, n).join('개, ')}개인 경우를 각각 세어 더하세요.`,
        `조건에 맞는 경우는 ${c.fav}가지 → ${ida(ratio(c.fav!, c.tot!, c.value))}.`,
      ],
      explanation: `앞·뒤를 순서대로 적은 ${c.tot}가지 가운데 조건에 맞는 것이 ${c.fav}가지라서 ${ida(ratio(c.fav!, c.tot!, c.value))}.`,
    };
  },
};

const twoDigit: Template = {
  id: 'two-digit',
  tier: 1,
  form: 'int',
  unit: '개',
  sample(rng) {
    const zero = rng.int(2);
    const m = 4 + rng.int(3);
    const cond = rng.int(4);
    const x = cond === 3 ? 10 * (2 + rng.int(3)) + 1 + rng.int(9) : 0;
    return { zero, m, cond, x };
  },
  compute({ zero, m, cond, x }) {
    if (!inR(zero, 0, 1) || !inR(m, 3, 7) || !inR(cond, 0, 3)) return null;
    const digits = zero ? range(0, m - 1) : range(1, m);
    const nums = orderedPairs(digits).filter(([a]) => a !== 0).map(([a, b]) => 10 * a + b);
    const ok = (v: number) => (cond === 0 ? v % 2 === 0 : cond === 1 ? v % 2 === 1 : cond === 2 ? v % 3 === 0 : v >= x);
    const fav = nums.filter(ok).length;
    if (fav < 2 || fav === nums.length) return null;
    return { value: frac(fav), fav, tot: nums.length };
  },
  render({ zero, m, cond, x }, c, rng) {
    const digits = zero ? range(0, m - 1) : range(1, m);
    const ok = (v: number) => (cond === 0 ? v % 2 === 0 : cond === 1 ? v % 2 === 1 : cond === 2 ? v % 3 === 0 : v >= x);
    const nums = orderedPairs(digits).filter(([a]) => a !== 0).map(([a, b]) => 10 * a + b).filter(ok).sort((a, b) => a - b);
    const what = ['짝수는', '홀수는', '3의 배수는', `${x} 이상인 수는`][cond];
    const ds = digits.join(', ');
    const text = rng.int(2)
      ? `숫자 카드 ${josa(ds, '이', '가')} 한 장씩 있습니다. 이 중 두 장을 골라 늘어놓아 두 자리 수를 만들 때, 만들 수 있는 ${what} 모두 몇 개인가요?`
      : `${ds} 가운데 서로 다른 두 숫자로 두 자리 수를 만듭니다. 이 중 ${what} 모두 몇 개인가요?`;
    const l2 = [
      `일의 자리가 짝수인 경우로 나눠 세세요.${zero ? ' 일의 자리가 0이면 십의 자리는 자유롭지만, 아니면 0을 십의 자리에 둘 수 없어요.' : ''}`,
      `일의 자리가 홀수인 경우로 나눠 세세요.`,
      `두 숫자의 합이 3의 배수이면 그 두 자리 수도 3의 배수예요. 합이 3의 배수가 되는 두 숫자부터 찾으세요.`,
      `십의 자리가 ${Math.floor(x / 10)}보다 큰 경우와 ${Math.floor(x / 10)}인 경우로 나눠 세세요.`,
    ][cond];
    const list = nums.length <= 16 ? nums.join(', ') : `${nums.slice(0, 6).join(', ')}, … ${nums[nums.length - 1]}`;
    return {
      text,
      hints: [
        zero ? '십의 자리에는 0이 올 수 없다는 점에 주의하세요.' : '십의 자리 숫자를 먼저 정하고, 일의 자리에 올 수 있는 숫자를 세어 보세요.',
        l2,
        `조건에 맞는 수는 ${josaRo(list)} 모두 ${c.fav}개예요.`,
      ],
      explanation: `만들 수 있는 두 자리 수 ${c.tot}개 가운데 조건에 맞는 것은 ${list}의 ${c.fav}개예요.`,
    };
  },
};

const seats: Template = {
  id: 'seats',
  tier: 1,
  form: 'int',
  sample(rng) {
    return { n: 4 + rng.int(3), mode: rng.int(3) };
  },
  compute({ n, mode }) {
    if (!inR(n, 3, 7) || !inR(mode, 0, 2)) return null;
    const ps = perms(range(0, n - 1));
    const fav = ps.filter((p) => {
      const a = p.indexOf(0);
      const b = p.indexOf(1);
      return mode === 0 ? Math.abs(a - b) === 1 : mode === 1 ? a === 0 || a === n - 1 : Math.min(a, b) === 0 && Math.max(a, b) === n - 1;
    }).length;
    return { value: frac(fav), fav, tot: ps.length };
  },
  render({ n, mode }, c, rng) {
    const [A, B] = rng.shuffle([...NAMES]);
    const head = `${josa(A, '과', '와')} ${josa(B, '을', '를')} 포함한 ${n}명이 한 줄로 섭니다.`;
    const ask = [
      `${josa(A, '과', '와')} ${josa(B, '이', '가')} 바로 옆에 붙어 서는 방법은 모두 몇 가지인가요?`,
      `${josa(A, '이', '가')} 맨 앞 또는 맨 뒤에 서는 방법은 모두 몇 가지인가요?`,
      `${josa(A, '과', '와')} ${josa(B, '이', '가')} 줄의 양 끝에 서는 방법은 모두 몇 가지인가요?`,
    ][mode];
    const f = (k: number) => `${k}! = ${fact(k)}`;
    const hints: [string, string, string][] = [
      [
        `${josa(A, '과', '와')} ${josa(B, '을', '를')} 한 사람처럼 묶어 생각해 보세요.`,
        `묶음을 한 명으로 치면 ${n - 1}명을 줄 세우는 셈이고, 묶음 안에서 둘이 자리를 바꾸는 2가지를 곱해요.`,
        `${f(n - 1)}가지에 2를 곱해 ${c.fav}가지예요.`,
      ],
      [
        `${A}의 자리부터 정하세요. 맨 앞 또는 맨 뒤, 2가지예요.`,
        `나머지 ${n - 1}명은 남은 자리에 아무렇게나 서면 돼요.`,
        `2 × ${f(n - 1)} → ${c.fav}가지예요.`,
      ],
      [
        `양 끝 두 자리에 ${josa(A, '과', '와')} ${josa(B, '이', '가')} 서는 방법부터 세세요. 둘이 자리를 바꿀 수 있으니 2가지예요.`,
        `가운데 ${n - 2}자리에는 나머지 ${n - 2}명이 아무렇게나 서요.`,
        `2 × ${f(n - 2)} → ${c.fav}가지예요.`,
      ],
    ];
    return { text: `${head} ${ask}`, hints: hints[mode], explanation: `${hints[mode][1]} 그래서 ${hints[mode][2]}` };
  },
};

/** 길 찾기: 오른쪽(R)·위(U)로만 가는 모든 최단 경로를 나열한다 */
export function gridPaths(w: number, h: number): [number, number][][] {
  const out: [number, number][][] = [];
  for (let mask = 0; mask < 1 << (w + h); mask++) {
    let ones = 0;
    for (let i = 0; i < w + h; i++) if (mask & (1 << i)) ones++;
    if (ones !== w) continue;
    const pts: [number, number][] = [[0, 0]];
    let x = 0;
    let y = 0;
    for (let i = 0; i < w + h; i++) {
      if (mask & (1 << i)) x++;
      else y++;
      pts.push([x, y]);
    }
    out.push(pts);
  }
  return out;
}

const routes: Template = {
  id: 'routes',
  tier: 1,
  form: 'int',
  sample(rng) {
    const w = 2 + rng.int(3);
    const h = 2 + rng.int(2);
    const via = rng.int(2);
    const px = via ? 1 + rng.int(w - 1) : 0;
    const py = via ? rng.int(h + 1) : 0;
    return { w, h, via, px, py };
  },
  compute({ w, h, via, px, py }) {
    if (!inR(w, 1, 5) || !inR(h, 1, 5) || !inR(via, 0, 1)) return null;
    if (via && (!inR(px, 0, w) || !inR(py, 0, h) || (px === 0 && py === 0) || (px === w && py === h))) return null;
    const ps = gridPaths(w, h);
    const fav = via ? ps.filter((p) => p.some(([x, y]) => x === px && y === py)).length : ps.length;
    return { value: frac(fav), fav, tot: ps.length, aux: via ? { a: gridPaths(px, py).length, b: gridPaths(w - px, h - py).length } : undefined };
  },
  render({ w, h, via, px, py }, c) {
    const text = `그림과 같은 바둑판 모양의 길이 있습니다. A에서 B까지 ${via ? 'P를 반드시 지나서 ' : ''}가장 짧은 길로 가는 방법은 모두 몇 가지인가요?`;
    const hints: [string, string, string] = via
      ? [
          `가장 짧은 길은 오른쪽으로 ${w}칸, 위로 ${h}칸만 가는 길이에요.`,
          `A에서 P까지, P에서 B까지 가는 방법을 따로 세어 곱하세요.`,
          `A→P ${c.aux!.a}가지, P→B ${c.aux!.b}가지라서 ${c.aux!.a} × ${c.aux!.b} = ${c.fav}가지예요.`,
        ]
      : [
          `가장 짧은 길은 오른쪽으로 ${w}칸, 위로 ${h}칸만 가는 길이에요.`,
          `→ ${w}개와 ↑ ${h}개를 한 줄로 늘어놓는 방법의 수와 같아요. 교차점마다 ‘왼쪽에서 오는 수 + 아래에서 오는 수’를 적어 가도 돼요.`,
          `${w + h}칸 가운데 → ${w}칸의 자리를 고르는 방법이므로 ${c.fav}가지예요.`,
        ];
    return {
      text,
      hints,
      explanation: via ? hints[2] : `→ ${w}개와 ↑ ${h}개를 늘어놓는 방법의 수 = ${c.fav}가지예요.`,
      figure: { kind: 'grid', w, h, via: via ? [px, py] : undefined },
    };
  },
};

const committee: Template = {
  id: 'committee',
  tier: 1,
  form: 'int',
  sample(rng) {
    return { n: 5 + rng.int(4), k: 2 + rng.int(2), mode: rng.int(3) };
  },
  compute({ n, k, mode }) {
    if (!inR(n, 4, 9) || !inR(k, 2, 3) || !inR(mode, 0, 2)) return null;
    const people = range(0, n - 1);
    if (mode === 1) {
      const all = combos(people, k).flatMap((cb) => perms(cb));
      return { value: frac(all.length), fav: all.length, tot: all.length };
    }
    const cs = combos(people, k);
    const fav = cs.filter((cb) => cb.includes(0) && (mode === 0 || !cb.includes(1))).length;
    return { value: frac(fav), fav, tot: cs.length };
  },
  render({ n, k, mode }, c, rng) {
    const [A, B] = rng.shuffle([...NAMES]);
    if (mode === 1) {
      const roles = k === 2 ? '회장 1명과 부회장 1명을' : '회장, 부회장, 총무를 1명씩';
      return {
        text: `동아리 회원 ${n}명 가운데 ${roles} 뽑으려고 합니다. 한 사람이 두 역할을 맡을 수 없을 때, 뽑는 방법은 모두 몇 가지인가요?`,
        hints: [
          '역할이 서로 다르므로 누가 어느 역할을 맡는지(순서)가 중요해요.',
          `회장을 먼저 ${n}가지로 정하고, 다음 역할은 남은 사람 가운데서 고르세요.`,
          `${range(n - k + 1, n).reverse().join(' × ')} = ${c.fav}가지예요.`,
        ],
        explanation: `회장 ${n}가지, 부회장은 남은 ${n - 1}가지${k === 3 ? `, 총무는 ${n - 2}가지` : ''}를 차례로 곱해 ${c.fav}가지예요.`,
      };
    }
    const ask = mode === 0 ? `${josa(A, '이', '가')} 반드시 뽑히는 경우는` : `${josa(A, '은', '는')} 뽑히고 ${josa(B, '은', '는')} 뽑히지 않는 경우는`;
    const rest = mode === 0 ? n - 1 : n - 2;
    return {
      text: `학생 ${n}명 가운데 대표 ${k}명을 순서 없이 뽑으려고 합니다. ${ask} 모두 몇 가지인가요?`,
      hints: [
        mode === 0 ? `${josa(A, '은', '는')} 이미 뽑혔다고 놓고 남은 자리를 생각하세요.` : `${josa(A, '은', '는')} 뽑힌 것으로, ${josa(B, '은', '는')} 아예 빠진 것으로 생각하세요.`,
        `남은 ${rest}명 가운데 ${k - 1}명을 순서 없이 고르면 돼요.`,
        `${rest}명 중 ${k - 1}명을 고르는 방법은 ${c.fav}가지예요.`,
      ],
      explanation: `${josa(A, '을', '를')} 먼저 넣고 남은 ${rest}명 가운데 ${k - 1}명을 고르면 되므로 ${c.fav}가지예요.`,
    };
  },
};

export const TIER1: Template[] = [diceSum, coins, twoDigit, seats, routes, committee];
