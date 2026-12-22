/**
 * 저울·동전: 양팔 저울을 제한 횟수만 써서 가짜 동전을 찾는다. 저울은 심술궂은 상대(logic.ts 참고).
 *
 * 등급:
 *   R1 가짜가 무거운지/가벼운지 앎, 동전 4~9개, 2회
 *   R2 무게 방향 모름, 동전 3~6개 (기준 동전 있음/없음, 방향까지 맞히기 있음/없음)
 *   R3 무게 방향 모름, 동전 7~12개, 3회
 *   R4 방향 모름 동전 13개 이상(13~14개 3회, 36~41개 4회) 또는 가짜 2개(둘 다 무거움)
 * 제한 횟수는 언제나 게임 트리 탐색으로 구한 최소 횟수와 같다(빡빡함).
 *
 * 해의 유일성: 제한 안에 확정하는 어떤 전략도 정답이므로 countSolutions 는
 * "제한 횟수로는 가릴 수 있고 한 번 적게는 가릴 수 없다"(제한 = 진짜 최소)면 1 을 돌려준다.
 * 저장된 정답은 결정적인 심술궂은 저울을 상대로 한 최적 저울질 순서 + 답이다.
 */
import type { CheckResult, Grader, GradeResult, Hint, HintProvider, PlayModel, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../common/def';
import {
  adversary, answerMatches, bestWeighing, candidates, classCount, coinLabel, determined, initKnow, knowFromHistory, replayPans,
  solvable, total, validPans,
} from './logic';
import type { BalanceAnswer, BalanceMove, BalancePuzzle, BalanceSolution, BalanceState, Pans } from './types';

export const needsDir = (p: BalancePuzzle) => p.fakes === 1 && p.fake === 'unknown' && p.needDirection;

const wellFormed = (p: BalancePuzzle) =>
  Number.isInteger(p.n) && p.n >= 2 && p.n <= 41 && Number.isInteger(p.refs) && p.refs >= 0 && p.refs <= 2 &&
  (p.fakes === 1 || (p.fakes === 2 && p.fake === 'heavy' && p.n <= 8)) &&
  ['heavy', 'light', 'unknown'].includes(p.fake) && Number.isInteger(p.weighings) && p.weighings >= 1 && p.weighings <= 5;

const validator: Validator<BalancePuzzle, BalanceSolution> = {
  countSolutions: (p) => {
    if (!wellFormed(p)) return 0;
    const k0 = initKnow(p);
    return solvable(p, k0, p.weighings) && !solvable(p, k0, p.weighings - 1) ? 1 : 0;
  },
  isSolution: (p, s) => {
    if (!wellFormed(p) || !s || !Array.isArray(s.plan) || s.plan.length > p.weighings) return false;
    const r = replayPans(p, s.plan);
    return !!r && answerMatches(p, r.know, s.answer);
  },
};

export function tierOf(p: BalancePuzzle): Round | null {
  if (p.fakes === 2) return 4;
  if (p.fake !== 'unknown') return p.n >= 4 && p.n <= 9 && p.refs === 0 ? 1 : null;
  if (p.n <= 6) return 2;
  if (p.n <= 12) return 3;
  return 4;
}

const grader: Grader<BalancePuzzle> = {
  grade: (p): GradeResult | null => {
    if (!wellFormed(p)) return null;
    const tier = tierOf(p);
    if (!tier) return null;
    const cases = classCount(p, initKnow(p));
    const hardest = p.fakes === 2 ? 'two-fakes' : p.fake !== 'unknown' ? 'known-direction' : `unknown-${p.needDirection ? 'dir' : 'coin'}${p.refs ? '-ref' : ''}`;
    // 같은 라운드 안에서: 경우의 수가 3^횟수에 가까울수록(여유가 없을수록) 어렵다
    return { tier, hardest, techniqueCounts: { cases, weighings: p.weighings }, score: Math.round((1000 * cases) / 3 ** p.weighings + p.n) / 10 };
  },
};

const fresh = (p: BalancePuzzle): BalanceState => ({ pans: new Array(total(p)).fill(0), history: [], pick: [], dir: null });

function weighWith(p: BalancePuzzle, st: BalanceState, pans: Pans): BalanceState {
  if (st.history.length >= p.weighings || !validPans(p, pans)) return st;
  const know = knowFromHistory(p, st.history);
  const result = adversary(p, know, pans, p.weighings - st.history.length - 1);
  return {
    ...st,
    pans: new Array(total(p)).fill(0),
    history: [...st.history, { left: [...pans.left].sort((a, b) => a - b), right: [...pans.right].sort((a, b) => a - b), result }],
  };
}

const pansOf = (st: BalanceState): Pans => ({
  left: st.pans.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0),
  right: st.pans.map((v, i) => (v === 2 ? i : -1)).filter((i) => i >= 0),
});

const model: PlayModel<BalancePuzzle, BalanceSolution, BalanceState, BalanceMove> = {
  init: (rec) => fresh(rec.puzzle),
  apply: (st, m, rec) => {
    const p = rec.puzzle;
    if (!m) return st;
    const okCoin = (i: number) => Number.isInteger(i) && i >= 0 && i < total(p);
    switch (m.t) {
      case 'cycle': {
        if (!okCoin(m.i) || st.history.length >= p.weighings) return st;
        const pans = st.pans.slice();
        pans[m.i] = (pans[m.i] + 1) % 3;
        return { ...st, pans };
      }
      case 'clear':
        return st.pans.some((v) => v) ? { ...st, pans: new Array(total(p)).fill(0) } : st;
      case 'weigh':
        return weighWith(p, st, pansOf(st));
      case 'weighSet':
        return weighWith(p, st, { left: m.left ?? [], right: m.right ?? [] });
      case 'pick': {
        if (!Number.isInteger(m.i) || m.i < 0 || m.i >= p.n) return st;
        if (st.pick.includes(m.i)) return { ...st, pick: st.pick.filter((x) => x !== m.i) };
        const pick = p.fakes === 1 ? [m.i] : [...st.pick, m.i].slice(-2);
        return { ...st, pick };
      }
      case 'dir':
        if (m.d !== 'heavy' && m.d !== 'light') return st;
        return st.dir === m.d ? st : { ...st, dir: m.d };
      case 'answer': {
        if (!Array.isArray(m.coins) || !m.coins.every((i) => Number.isInteger(i) && i >= 0 && i < p.n)) return st;
        return { ...st, pick: [...m.coins], dir: m.dir ?? st.dir };
      }
      case 'rewind':
        if (!Number.isInteger(m.to) || m.to < 0 || m.to >= st.history.length) return st;
        return { ...st, pans: new Array(total(p)).fill(0), history: st.history.slice(0, m.to) };
    }
    return st;
  },
  check: (rec, st): CheckResult => {
    const p = rec.puzzle;
    const complete = st.pick.length === p.fakes && (!needsDir(p) || st.dir !== null);
    const ans: BalanceAnswer = { coins: st.pick, ...(st.dir ? { dir: st.dir } : {}) };
    return { complete, correct: complete && answerMatches(p, knowFromHistory(p, st.history), ans) };
  },
  solved: (rec) => {
    const p = rec.puzzle;
    const r = replayPans(p, rec.solution.plan);
    return { ...fresh(p), history: r ? r.history : [], pick: [...rec.solution.answer.coins], dir: rec.solution.answer.dir ?? null };
  },
};

const labels = (p: BalancePuzzle, xs: readonly number[]) => xs.map((i) => coinLabel(p, i)).join('·');
const answerText = (p: BalancePuzzle, a: BalanceAnswer) => {
  const coins = a.coins.map((i) => `${coinLabel(p, i)}번`).join('과 ');
  if (p.fakes === 2) return `가짜는 ${coins} 동전이에요.`;
  if (p.fake !== 'unknown') return `가짜는 ${coins} 동전이에요.`;
  const dir = a.dir === 'heavy' ? '무거워요' : a.dir === 'light' ? '가벼워요' : '';
  return needsDir(p) || dir ? `가짜는 ${coins} 동전이고, 진짜보다 ${dir}.` : `가짜는 ${coins} 동전이에요.`;
};

const hints: HintProvider<BalancePuzzle, BalanceSolution, BalanceState, BalanceMove> = {
  next: (rec, st): Hint<BalanceMove> | null => {
    const p = rec.puzzle;
    const know = knowFromHistory(p, st.history);
    const left = p.weighings - st.history.length;
    const cand = candidates(p, know);
    const cases = classCount(p, know);
    const candTxt = p.fakes === 1 && p.fake === 'unknown'
      ? `아직 의심스러운 동전: ${labels(p, cand.all) || '없음'} (무거울 수 있는 것 ${labels(p, cand.heavy) || '없음'} / 가벼울 수 있는 것 ${labels(p, cand.light) || '없음'}).`
      : `아직 의심스러운 동전: ${labels(p, cand.all) || '없음'}.`;
    const d = determined(p, know);
    if (d) {
      const apply: BalanceMove = { t: 'answer', coins: d.coins, ...(d.dir && needsDir(p) ? { dir: d.dir } : {}) };
      return {
        kind: 'deduction',
        level1: { text: `지금까지의 결과만으로 가짜를 확정할 수 있어요. ${candTxt}`, mark: { cells: cand.all } },
        level2: { text: p.fakes === 2
          ? '양쪽이 같으면 가짜가 양쪽에 하나씩 있거나, 둘 다 저울에 올리지 않은 동전이에요. 한쪽이 무거우면 무거운 쪽에 가짜가 적어도 하나 있고, 가벼운 쪽은 모두 진짜예요.'
          : '양쪽이 같으면 저울에 올린 동전은 모두 진짜예요. 한쪽이 무거우면 저울에 올리지 않은 동전은 모두 진짜예요. 이때 가짜는 무거운 쪽에 있는 무거운 동전이거나, 가벼운 쪽에 있는 가벼운 동전이에요.', mark: { cells: cand.all } },
        level3: { text: `${answerText(p, d)} 고른 뒤 ‘정답 확인’을 누르세요.`, mark: { cells: d.coins }, apply },
      };
    }
    const method =
      `남은 저울질 ${left}번으로 가릴 수 있는 경우는 최대 3^${left} = ${3 ** left}가지예요. 지금 남은 경우는 ${cases}가지. ` +
      `한 번 달 때 결과가 셋(왼쪽 무거움·오른쪽 무거움·평형)이니, 셋 중 어느 결과가 나와도 남는 경우가 ${3 ** Math.max(0, left - 1)}가지 이하가 되도록 나누세요.` +
      (p.refs || st.history.length ? ' 진짜로 밝혀진 동전(기준 동전)을 채워 넣으면 양쪽 개수를 맞출 수 있어요.' : '');
    if (left > 0 && solvable(p, know, left)) {
      const w = bestWeighing(p, know, left)!;
      return {
        kind: 'deduction',
        level1: { text: candTxt, mark: { cells: cand.all } },
        level2: { text: method, mark: { cells: cand.all } },
        level3: {
          text: `왼쪽 접시에 [${labels(p, w.left)}], 오른쪽 접시에 [${labels(p, w.right)}] 동전을 올려 달아 보세요. 어떤 결과가 나와도 남은 ${left - 1}번으로 가릴 수 있어요.`,
          mark: { cells: [...w.left, ...w.right] },
          apply: { t: 'weighSet', left: w.left, right: w.right },
        },
      };
    }
    // 이미 제한 안에 가릴 수 없게 됨: 되살릴 수 있는 가장 늦은 시점
    let k = st.history.length - 1;
    for (; k > 0; k--) if (solvable(p, knowFromHistory(p, st.history.slice(0, k)), p.weighings - k)) break;
    if (k < 0) k = 0;
    const where = k === 0 ? '처음으로' : `${k}번째 저울질 직후로`;
    return {
      kind: 'mistake',
      level1: { text: `남은 ${left}번으로는 어떤 결과가 나와도 가려낼 수 있다고 장담할 수 없어요. ${candTxt}`, mark: { cells: cand.all } },
      level2: { text: method, mark: {} },
      level3: { text: `${where} 되돌린 뒤 다르게 달아 보세요. ${k + 1}번째 저울질에서 경우를 셋으로 고르게 나누지 못했어요.`, mark: {}, apply: { t: 'rewind', to: k } },
    };
  },
};

export const def: BrainDef = {
  type: 'balance',
  nameKo: '저울·동전',
  rulesKo: [
    '운이 나빠도 정해진 횟수 안에 가짜를 반드시 찾을 수 있는 방법이 있어요. 그 방법을 생각해서 저울에 달아 보세요.',
    '저울 결과는 왼쪽이 무겁다, 오른쪽이 무겁다, 양쪽이 같다, 이렇게 세 가지예요. 가짜가 1개인 문제에서 양쪽이 같으면 저울에 올린 동전은 모두 진짜이고, 가짜는 올리지 않은 동전 중에 있어요.',
    '가짜가 2개인 문제에서는 양쪽에 가짜가 하나씩 올라가도 저울이 같게 나와요.',
    '예를 들어 동전 3개 중 무거운 가짜 1개를 찾을 때는 1번과 2번만 달아 보면 돼요. 한쪽이 무거우면 그 동전이 가짜이고, 양쪽이 같으면 3번이 가짜예요.',
    '가짜는 미리 정해져 있지 않아요. 게임은 지금까지 나온 결과와 어긋나지 않는 범위에서 가짜를 찾기 가장 어려운 결과를 보여 줘요. 되돌린 뒤 다르게 달면 가짜가 바뀔 수 있으니, 되돌리기 전에 본 결과는 단서로 쓸 수 없어요.',
    '동전을 누를 때마다 왼쪽 접시 → 오른쪽 접시 → 내려놓기 순서로 옮겨져요. 양쪽 동전 수를 같게 맞추고 ‘저울에 달기’를 누르세요.',
    '가짜를 알아냈으면 ‘가짜 고르기’에서 동전을 고르고 ‘정답 확인’을 누르세요. 무거운지 가벼운지 묻는 문제에서는 그것도 골라요. 가짜일 수 있는 동전이 둘 이상 남았을 때 찍으면 오답이에요.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: false,
};
