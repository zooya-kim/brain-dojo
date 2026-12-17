/**
 * 강 건너기·이동 계획: 모두를 건너편으로 옮긴다. 제한(이동 횟수 또는 걸린 시간)은 진짜 최솟값.
 *
 * 등급 (제약 종류: 갈등 쌍 conflict / 수적 열세 outnumber / 무게 weight / 시간 time):
 *   R1 이동형, 제약 1종, 최소 7~10번
 *   R2 이동형, 제약 1종, 최소 11~17번
 *   R3 시간 가중형 (손전등 하나, 함께 건너면 느린 사람 기준)
 *   R4 제약 2종 이상 결합 — 어느 한 제약을 빼도 최솟값이 줄어야(둘 다 실제로 작동해야) 하고, 이동형이면 최소 9번 이상
 *
 * 해의 유일성: 제한 안에서 끝내는 어떤 계획도 정답으로 받는 이동형 퍼즐이므로, countSolutions 는
 * "제한 안에 풀 수 있고 제한이 다익스트라로 구한 진짜 최솟값과 같다"면 1 을 돌려준다.
 */
import type { CheckResult, Grader, GradeResult, Hint, HintProvider, PlayModel, Round, Validator } from '../../../core/types';
import { josa } from '../../../core/korean';
import type { BrainDef } from '../common/def';
import {
  constraintKinds, crossCost, vesselOf, crossed, crossProblem, groupText, isDone, optimum, replay, solveFrom, without,
} from './logic';
import type { RiverMove, RiverPuzzle, RiverSolution, RiverState } from './types';


const wellFormed = (p: RiverPuzzle) =>
  (p.kind === 'boat' || p.kind === 'bridge') && Array.isArray(p.entities) && p.entities.length >= 2 && p.entities.length <= 9 &&
  Number.isInteger(p.capacity) && p.capacity >= 1 && Number.isInteger(p.limit) && p.limit > 0;

const validator: Validator<RiverPuzzle, RiverSolution> = {
  countSolutions: (p) => {
    if (!wellFormed(p)) return 0;
    const o = optimum(p);
    return o && o.cost === p.limit ? 1 : 0;
  },
  isSolution: (p, s) => {
    if (!wellFormed(p) || !Array.isArray(s)) return false;
    const r = replay(p, s);
    return !!r && isDone(p, r) && r.cost <= p.limit;
  },
};

export function gradeRiver(p: RiverPuzzle): GradeResult | null {
  if (!wellFormed(p)) return null;
  const o = optimum(p);
  if (!o) return null;
  const kinds = constraintKinds(p);
  const hardest = kinds.join('+');
  const score = o.plan.length * 10 + p.entities.length;
  const base = { hardest, techniqueCounts: { optimum: o.cost, crossings: o.plan.length }, score };
  const binds = (k: string) => {
    const q = optimum(without(p, k));
    return !!q && q.cost < o.cost;
  };
  let tier: Round | null = null;
  if (kinds.length === 1 && kinds[0] === 'time') tier = 3;
  else if (kinds.length >= 2) {
    const ok = kinds.filter((k) => k !== 'time').every(binds) && (p.kind === 'bridge' || o.cost >= 9);
    tier = ok ? 4 : null;
  } else if (kinds.length === 1) {
    if (o.cost >= 7 && o.cost <= 10) tier = 1;
    else if (o.cost >= 11 && o.cost <= 17) tier = 2;
  }
  return tier ? { tier, ...base } : null;
}

const grader: Grader<RiverPuzzle> = { grade: gradeRiver };

const fresh = (): RiverState => ({ right: 0, side: 0, load: [], log: [], cost: 0 });

function replayState(p: RiverPuzzle, log: readonly number[][]): RiverState {
  let st = fresh();
  for (const who of log) {
    st = { right: crossed(st.right, who), side: st.side ? 0 : 1, load: [], log: [...st.log, who], cost: st.cost + crossCost(p, who) };
  }
  return st;
}

const model: PlayModel<RiverPuzzle, RiverSolution, RiverState, RiverMove> = {
  init: () => fresh(),
  apply: (st, m, rec) => {
    const p = rec.puzzle;
    if (!m) return st;
    if (m.t === 'load') {
      const e = m.e;
      if (!Number.isInteger(e) || e < 0 || e >= p.entities.length || isDone(p, st)) return st;
      if (st.load.includes(e)) return { ...st, load: st.load.filter((x) => x !== e) };
      if (((st.right >> e) & 1) !== st.side || st.load.length >= p.capacity) return st;
      return { ...st, load: [...st.load, e].sort((a, b) => a - b) };
    }
    if (m.t === 'cross') {
      const who = (m.who ?? st.load).slice().sort((a, b) => a - b);
      if (crossProblem(p, st.right, st.side, who)) return st;
      return {
        right: crossed(st.right, who), side: st.side ? 0 : 1, load: [],
        log: [...st.log, who], cost: st.cost + crossCost(p, who),
      };
    }
    if (m.t === 'rewind') {
      if (!Number.isInteger(m.to) || m.to < 0 || m.to >= st.log.length) return st;
      return replayState(p, st.log.slice(0, m.to));
    }
    return st;
  },
  check: (rec, st): CheckResult => {
    const complete = isDone(rec.puzzle, st);
    return { complete, correct: complete && st.cost <= rec.puzzle.limit };
  },
  solved: (rec) => replayState(rec.puzzle, rec.solution),
};

const unit = (p: RiverPuzzle, v: number) => (p.kind === 'bridge' ? `${v}분` : `${v}번`);

const hints: HintProvider<RiverPuzzle, RiverSolution, RiverState, RiverMove> = {
  next: (rec, st): Hint<RiverMove> | null => {
    const p = rec.puzzle;
    if (isDone(p, st) && st.cost <= p.limit) return null;
    const method = p.kind === 'bridge'
      ? '가장 느린 두 사람은 함께 건너게 하고, 손전등은 가장 빠른 사람들이 되가져오게 하는 것이 시간을 아끼는 핵심이에요. 빠른 한 사람이 매번 데려다주는 방법과 비교해 보세요.'
      : p.outnumber
        ? '양쪽 강가와 배 위의 수를 매번 세어 보세요. 한쪽 무리를 모두 먼저 보내거나, 같은 수끼리 짝지어 옮기는 순간이 갈림길이에요.'
        : '건너간 뒤 남는 조합이 안전한지 먼저 확인하세요. 이미 건너간 것을 다시 데려오는 한 수가 필요한 경우가 많아요.';
    const sol = solveFrom(p, st.right, st.side);
    if (sol && st.cost + sol.cost <= p.limit) {
      const who = sol.plan[0];
      const dir = st.side === 0 ? '건너편으로' : '이쪽으로';
      const verb = p.kind === 'bridge' ? '건너가세요' : `${josa(vesselOf(p), '을', '를')} 타고 가세요`;
      return {
        kind: 'deduction',
        level1: {
          text: `${p.kind === 'bridge' ? '손전등은' : josa(vesselOf(p), '은', '는')} ${st.side ? '건너편' : '이쪽'}에 있어요. 지금부터 최소 ${unit(p, sol.cost)}${p.kind === 'bridge' ? '이면' : ' 더 건너면'} 끝낼 수 있어요.`,
          mark: { units: [st.side ? 'right' : 'left'] },
        },
        level2: { text: method, mark: { units: [st.side ? 'right' : 'left'] } },
        level3: {
          text: `${groupText(p, who)}${who.length > 1 ? ' 함께' : ''} ${dir} ${verb}.`,
          mark: { cells: who },
          apply: { t: 'cross', who },
        },
      };
    }
    // 제한 안에 끝낼 수 없음: 되살릴 수 있는 가장 늦은 시점을 찾는다
    let k = st.log.length - 1;
    for (; k > 0; k--) {
      const s = replayState(p, st.log.slice(0, k));
      const r = solveFrom(p, s.right, s.side);
      if (r && s.cost + r.cost <= p.limit) break;
    }
    if (k < 0) k = 0;
    const where = k === 0 ? '처음 상태로' : `${k}번째 이동 직후로`;
    const limitTxt = p.kind === 'bridge' ? `${p.limit}분` : `${p.limit}번`;
    return {
      kind: 'mistake',
      level1: { text: `지금 상태에서는 제한(${limitTxt}) 안에 모두 건널 수 없어요.`, mark: {} },
      level2: { text: `${method} 되돌리기로 앞선 선택을 바꿔 보세요.`, mark: {} },
      level3: {
        text: `${where} 되돌리면 아직 제한 안에 끝낼 수 있어요. (지금까지 ${st.log.length}번 건넜어요.)`,
        mark: {},
        apply: { t: 'rewind', to: k },
      },
    };
  },
};

export const def: BrainDef = {
  type: 'river',
  nameKo: '강 건너기',
  rulesKo: [
    '모두를 건너편으로 옮기세요. 이쪽(배·손전등이 있는 쪽)에 있는 이를 눌러 태우고 ‘건너기’를 누릅니다.',
    '문제마다 정원, 노 젓는 사람, 함께 두면 안 되는 조합, 무게·시간 같은 조건이 있어요. 조건을 어기는 이동은 막히고 이유를 알려 줘요 (오답으로 세지 않아요).',
    '이동 횟수(또는 걸린 시간)가 제한 안이어야 정답이에요. 제한은 가능한 최솟값입니다.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
