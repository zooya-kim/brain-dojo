/**
 * 브릿지(하시): 섬의 숫자만큼 다리를 놓아 모든 섬을 하나로 잇는다.
 * 다리는 가로·세로 직선, 두 섬 사이에 최대 2개, 서로 가로지를 수 없다.
 *
 * 등급 (사람 기법 솔버가 꼭 필요로 한 가장 어려운 단계):
 *   R1 7×7   섬 8~12   P1만   (다리 수 포화, 하나 남은 이웃)
 *   R2 9×9   섬 12~18  P2 필요 (최소 다리, 1-1·2=2 고립 방지)
 *   R3 12×12 섬 20~28  P3 필요 (닫힌 무리 방지, 유일한 출구)
 *   R4 15×15 섬 28~40  P4 필요 (가정과 모순, 깊이 1)
 */
import { hasBatchim, josa } from '../../../core/korean';
import type { CheckResult, GradeResult, Grader, Hint, HintMark, HintProvider, PlayModel, PuzzleRecord, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import {
  allDone, applyStep, type BGeo, components, countSolutionsB, geoOf, initRange, islandName, normalize, other, pairName, remOf,
  solveHuman, type Step, TECH, type TechId, nextStep,
} from './logic';
import type { BridgesMove, BridgesPuzzle, BridgesSolution, BridgesState } from './types';

export const SIZES: Record<Round, { size: number; islands: [number, number] }> = {
  1: { size: 7, islands: [8, 12] },
  2: { size: 9, islands: [12, 18] },
  3: { size: 12, islands: [20, 28] },
  4: { size: 15, islands: [28, 40] },
};
const WEIGHT = { 1: 1, 2: 4, 3: 10, 4: 25 } as const;

const wellFormed = (p: BridgesPuzzle) =>
  !!p && Number.isInteger(p.w) && Number.isInteger(p.h) && p.w >= 2 && p.h >= 2 && p.w <= 20 && p.h <= 20 && Array.isArray(p.islands) &&
  p.islands.length >= 2 &&
  p.islands.every((t) => Array.isArray(t) && t.length === 3 && t[0] >= 0 && t[0] < p.h && t[1] >= 0 && t[1] < p.w && t[2] >= 1 && t[2] <= 8) &&
  new Set(p.islands.map(([r, c]) => r * p.w + c)).size === p.islands.length;

export function gradeBridges(p: BridgesPuzzle): GradeResult | null {
  if (!wellFormed(p)) return null;
  const r = solveHuman(p, 4);
  if (!r.solved || r.maxLevel < 1) return null;
  const tier = r.maxLevel as Round;
  let hardest: TechId | null = null;
  for (const id of Object.keys(TECH) as TechId[]) {
    if (TECH[id].level !== tier || !r.counts[id]) continue;
    if (!hardest || r.counts[id]! > r.counts[hardest]!) hardest = id;
  }
  let score = 0;
  for (const [id, n] of Object.entries(r.counts) as [TechId, number][]) score += WEIGHT[TECH[id].level] * n;
  return { tier, hardest: hardest!, techniqueCounts: r.counts as Record<string, number>, score: score * 10 + p.islands.length };
}

export function explain(g: GradeResult): string {
  const parts = (Object.entries(g.techniqueCounts) as [TechId, number][])
    .sort((a, b) => TECH[b[0]].level - TECH[a[0]].level || b[1] - a[1])
    .map(([id, n]) => `${TECH[id].name} ${n}번`);
  return `풀이에 쓴 기법: ${parts.join(', ')}. 가장 어려운 고비는 '${TECH[g.hardest as TechId].name}'${hasBatchim(TECH[g.hardest as TechId].name) ? '이었어요' : '였어요'}.`;
}

const validator: Validator<BridgesPuzzle, BridgesSolution> = {
  countSolutions: (p, limit) => (wellFormed(p) ? countSolutionsB(p, limit) : 0),
  isSolution: (p, s) => {
    if (!wellFormed(p)) return false;
    const g = geoOf(p);
    if (!Array.isArray(s) || s.length !== g.pairs.length || !s.every((v) => Number.isInteger(v) && v >= 0 && v <= 2)) return false;
    const r = { lo: Int8Array.from(s), hi: Int8Array.from(s) };
    if (g.pairs.some((pp, i) => s[i] > 0 && pp.cross.some((q) => s[q] > 0))) return false;
    if (!g.need.every((n, i) => remOf(g, r, i) === 0 && n > 0)) return false;
    return Math.max(...components(g, r.lo)) === 0;
  },
};

const grader: Grader<BridgesPuzzle> = { grade: gradeBridges };

const model: PlayModel<BridgesPuzzle, BridgesSolution, BridgesState, BridgesMove> = {
  init: (rec) => ({ b: new Array(geoOf(rec.puzzle).pairs.length).fill(0) }),
  apply: (st, m, rec) => {
    if (!m || m.t !== 'set' || !Array.isArray(m.items)) return st;
    const g = geoOf(rec.puzzle);
    let next: number[] | null = null;
    for (const it of m.items) {
      if (!it || !Number.isInteger(it.p) || it.p < 0 || it.p >= st.b.length || !Number.isInteger(it.v) || it.v < 0 || it.v > 2) return st;
      const cur = next ?? st.b;
      if (cur[it.p] === it.v) continue;
      // 놓인 다리를 가로지를 수 없다
      if (it.v > 0 && g.pairs[it.p].cross.some((q) => cur[q] > 0)) return st;
      next ??= st.b.slice();
      next[it.p] = it.v;
    }
    return next ? { b: next } : st;
  },
  check: (rec, st): CheckResult => {
    const g = geoOf(rec.puzzle);
    const correct = st.b.every((v, i) => v === rec.solution[i]);
    const r = { lo: Int8Array.from(st.b), hi: Int8Array.from(st.b) };
    const complete = g.need.every((_, i) => remOf(g, r, i) === 0);
    return { complete: complete || correct, correct };
  },
  solved: (rec) => ({ b: rec.solution.slice() }),
};

// ── 힌트 ─────────────────────────────────────

const cellOf = (g: BGeo, i: number) => g.pos[i][0] * g.w + g.pos[i][1];

function why(w: string): string {
  return w === 'conn' ? '섬들이 모두 하나로 이어질 수 없게 돼요' : '어떤 섬의 숫자를 맞출 수 없게 돼요';
}

/** 보이지 않는 단계(더 놓을 수 없음)의 설명 */
function hiddenText(g: BGeo, s: Step): string {
  const p = s.sets[0][0];
  const { a, b } = g.pairs[p];
  switch (s.tech) {
    case 'br-iso': {
      const k = g.need[a];
      return k === 1
        ? `${josa(islandName(g, a), '과', '와')} ${josa(islandName(g, b), '은', '는')} 둘 다 1이라, 서로 이으면 두 섬만 따로 떨어져요. 그래서 둘 사이에는 다리를 놓을 수 없어요.`
        : `${josa(islandName(g, a), '과', '와')} ${josa(islandName(g, b), '은', '는')} 둘 다 2라, 다리 2개로 이으면 두 섬만 따로 떨어져요. 그래서 둘 사이 다리는 많아야 1개예요.`;
    }
    case 'br-close':
      return `${pairName(g, p)}에 다리를 하나 더 놓으면 섬 ${s.group!.length}개짜리 무리가 모두 다 차서 나머지 섬과 이어질 수 없어요. 그래서 거기에는 더 놓을 수 없어요.`;
    case 'br-assume':
      return `${pairName(g, p)}에 다리를 하나 더 놓는다고 가정하면 ${why(s.assume!.why)}. 그래서 거기에는 더 놓을 수 없어요.`;
    default:
      return '';
  }
}

function setsText(g: BGeo, s: Step): string {
  return s.sets.map(([p, v]) => `${pairName(g, p)}에 다리 ${v}개`).join(', ');
}

function describe(rec: PuzzleRecord<BridgesPuzzle, BridgesSolution>, st: BridgesState, hidden: Step[], s: Step): Hint<BridgesMove> {
  const g = geoOf(rec.puzzle);
  const all = [...hidden, s];
  const hardest = all.reduce((m, x) => (TECH[x.tech].level > TECH[m.tech].level ? x : m), s);
  const islands = [...new Set(all.flatMap((x) => x.islands))];
  const pairsHidden = hidden.map((x) => x.sets[0][0]);
  const i0 = s.islands[0];
  const r = { lo: Int8Array.from(st.b), hi: Int8Array.from(st.b) };
  const rem = remOf(g, r, i0);
  const name = TECH[s.tech].name;
  let l1 = `${josa(islandName(g, i0), '을', '를')} 보세요.`;
  let l2 = '';
  let l3 = '';
  const result = `${setsText(g, s)}를 놓아요.`;
  switch (s.tech) {
    case 'br-sat':
      l2 = `${name}: 남은 이웃에 놓을 수 있는 다리를 모두 놓아야 숫자가 채워져요.`;
      l3 = `${islandName(g, i0)}에는 다리가 ${rem}개 더 필요한데, 더 놓을 수 있는 자리도 딱 ${rem}개뿐이에요. ${result}`;
      break;
    case 'br-only': {
      const p = s.sets[0][0];
      l2 = `${name}: 다리를 더 놓을 수 있는 이웃이 하나만 남은 섬은 남은 다리를 모두 그쪽으로 놓아요.`;
      l3 = `${islandName(g, i0)}에서 다리를 더 놓을 수 있는 곳은 ${islandName(g, other(g, p, i0))} 쪽뿐이에요. ${result}`;
      break;
    }
    case 'br-min':
      l2 = `${name}: 다른 이웃에 최대로 놓아도 숫자가 모자라면, 모자라는 만큼은 이 이웃에 놓아야 해요.`;
      l3 = `${islandName(g, i0)}에는 다리가 ${rem}개 더 필요해요. 어느 한 이웃을 빼고 나머지에 최대로 놓아도 모자라므로, ${result}`;
      break;
    case 'br-exit':
      l1 = `이미 다리로 이어진 섬 ${s.group!.length}개의 무리를 보세요.`;
      l2 = `${name}: 모든 섬은 하나로 이어져야 해요. 무리에서 밖으로 나갈 수 있는 길이 하나뿐이면 거기에 다리가 있어야 해요.`;
      l3 = `이 무리가 다른 섬과 이어질 수 있는 길은 ${pairName(g, s.sets[0][0])} 하나뿐이에요. ${result}`;
      break;
    case 'br-assume':
      l1 = `${pairName(g, s.assume!.p)}를 보세요.`;
      l2 = `${name}: 다리를 더 놓지 않는다고 가정하고 따라가 보면 모순이 생겨요.`;
      l3 = `${pairName(g, s.assume!.p)}에 다리를 더 놓지 않는다고 가정하면 ${why(s.assume!.why)}. 그래서 ${result}`;
      break;
    default:
      break;
  }
  if (hidden.length) {
    const pre = hidden.map((x) => hiddenText(g, x)).join(' ');
    l1 = `${l1} (먼저 다리를 놓을 수 없는 곳부터 찾아야 해요.)`;
    const h = hidden.reduce((m, x) => (TECH[x.tech].level > TECH[m.tech].level ? x : m), hidden[0]);
    const desc: Partial<Record<TechId, string>> = {
      'br-iso': '숫자가 같은 1-1이나 2=2를 꽉 채워 이으면 두 섬만 따로 떨어져요. 그런 다리는 놓을 수 없어요.',
      'br-close': '다리를 놓았을 때 숫자를 다 채운 섬끼리만 한 무리로 묶여 떨어지면 안 돼요.',
      'br-assume': '다리를 하나 더 놓는다고 가정하고 따라가 보면 모순이 생기는 곳이 있어요.',
    };
    l2 = `${TECH[h.tech].name}: ${desc[h.tech] ?? ''} 그렇게 놓을 수 없는 곳을 지우고 나면 ${l2}`;
    l3 = `${pre} ${l3}`;
  }
  const cells = islands.map((i) => cellOf(g, i));
  const mark1: HintMark = { cells };
  const mark2: HintMark = { cells, pattern: pairsHidden };
  const mark3: HintMark = { cells, pattern: pairsHidden, place: s.sets.map(([p, v]) => ({ cell: p, value: v })) };
  return {
    kind: 'deduction',
    level1: { text: l1, mark: mark1 },
    level2: { text: l2, techniqueId: hardest.tech, mark: mark2 },
    level3: { text: l3, mark: mark3, apply: { t: 'set', items: s.sets.map(([p, v]) => ({ p, v })) } },
  };
}

function mistake(rec: PuzzleRecord<BridgesPuzzle, BridgesSolution>, st: BridgesState): Hint<BridgesMove> | null {
  const g = geoOf(rec.puzzle);
  const p = st.b.findIndex((v, i) => v > rec.solution[i]);
  if (p < 0) return null;
  const sol = rec.solution[p];
  const { a, b } = g.pairs[p];
  const cells = [cellOf(g, a), cellOf(g, b)];
  return {
    kind: 'mistake',
    level1: { text: `정답보다 다리가 많은 곳이 있어요. ${josa(islandName(g, a), '을', '를')} 확인해 보세요.`, mark: { cells: [cells[0]] } },
    level2: { text: `${pairName(g, p)}의 다리가 정답보다 많아요.`, mark: { cells, pattern: [p] } },
    level3: {
      text: sol === 0 ? `${pairName(g, p)}의 다리를 없애요.` : `${pairName(g, p)}의 다리를 ${sol}개로 줄여요.`,
      mark: { cells, pattern: [p] },
      apply: { t: 'set', items: [{ p, v: sol }] },
    },
  };
}

const hints: HintProvider<BridgesPuzzle, BridgesSolution, BridgesState, BridgesMove> = {
  next: (rec, st) => {
    const m = mistake(rec, st);
    if (m) return m;
    const g = geoOf(rec.puzzle);
    const r = initRange(g, st.b);
    const hidden: Step[] = [];
    for (let guard = 0; guard < 200; guard++) {
      if (!normalize(g, r) || allDone(g, r)) return null;
      const s = nextStep(g, r, 4);
      if (!s) return null;
      if (s.kind === 'lo') return describe(rec, st, hidden, s);
      if (!applyStep(r, s)) return null;
      hidden.push(s);
    }
    return null;
  },
};

export const def: BrainDef = {
  type: 'bridges',
  nameKo: '브릿지',
  rulesKo: [
    '섬(동그라미)의 숫자만큼 그 섬에 다리를 놓습니다. 다리는 가로나 세로 직선으로 이웃한 두 섬을 잇습니다.',
    '두 섬 사이에는 다리를 2개까지 놓을 수 있고, 다리끼리 가로지를 수 없어요. 모든 섬이 다리로 하나로 이어져야 합니다.',
    '섬에서 이웃 섬 쪽으로 끌거나, 두 섬 사이 빈 곳을 누르면 다리가 0 → 1 → 2 → 0개로 바뀝니다. 섬을 누른 뒤 이웃 섬을 눌러도 돼요.',
    '숫자를 다 채운 섬은 속이 칠해집니다.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
