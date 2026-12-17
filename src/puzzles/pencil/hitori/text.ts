/** 히토리 힌트·해설 문장 */
import { josa, josaD } from '../../../core/korean';
import type { GradeResult, Hint, HintMark, PuzzleRecord } from '../../../core/types';
import { cellName, ctxOf, findStep, initKnown, REASON_KO, TECH_LEVEL, TECH_NAME, UNK, type Known, type Step, type TechId } from './logic';
import type { HitoriMove, HitoriPuzzle, HitoriSolution, HitoriState } from './types';

const LEVEL_KO = { 1: '기본', 2: '중급', 3: '고급', 4: '가정' } as const;

export function explain(p: HitoriPuzzle, g: GradeResult): string {
  const used = (Object.keys(g.techniqueCounts) as TechId[])
    .sort((a, b) => TECH_LEVEL[a] - TECH_LEVEL[b])
    .map((id) => `${TECH_NAME[id]} ${g.techniqueCounts[id]}번`);
  return `${p.n}×${p.n} 판. 가장 어려운 단계는 ‘${TECH_NAME[g.hardest as TechId]}’(${LEVEL_KO[g.tier]})이에요. 쓰인 기법: ${used.join(', ')}.`;
}

/** 플레이어 표시 → 솔버 상태 (동그라미 = 흰 칸, 겹치는 숫자가 없는 칸 = 처음부터 흰 칸) */
export function knownFromState(p: HitoriPuzzle, st: HitoriState): Known {
  const k = initKnown(ctxOf(p));
  for (let i = 0; i < k.length; i++) {
    if (st.cells[i] === 1) k[i] = 1;
    else if (st.cells[i] === 2) k[i] = 0;
  }
  return k;
}

const names = (n: number, cells: number[]) => {
  const s = cells.slice(0, 3).map((i) => cellName(n, i)).join(', ');
  return cells.length > 3 ? `${s} 등 ${cells.length}칸` : s;
};
const lineName = (n: number, a: number, b: number) =>
  Math.floor(a / n) === Math.floor(b / n) ? `${Math.floor(a / n) + 1}행` : `${(a % n) + 1}열`;

const METHOD: Record<TechId, string> = {
  'ht-neighbor': '칠한 칸끼리는 가로·세로로 붙을 수 없어요. 칠한 칸의 이웃은 모두 흰 칸이에요.',
  'ht-dup': '흰 칸으로 남은 숫자는 그 행과 열에서 하나뿐이어야 해요. 같은 행·열에 있는 같은 숫자는 칠해야 해요.',
  'ht-triple': '같은 숫자 셋이 나란히 있으면 가운데를 칠할 경우 양 끝이 둘 다 흰 칸이 되어 겹쳐요. 그래서 가운데는 흰 칸이고 양 끝은 칠한 칸이에요.',
  'ht-sandwich': '같은 숫자 두 개 사이에 낀 칸(a x a)을 칠하면 양옆이 둘 다 흰 칸이 되어 같은 숫자가 겹쳐요. 그래서 가운데 칸은 흰 칸이에요.',
  'ht-pair': '바로 붙은 같은 숫자 쌍은 둘 다 칠할 수 없으니 하나는 흰 칸이에요. 그러면 같은 줄의 다른 같은 숫자는 칠해야 해요.',
  'ht-isolate': '어떤 칸을 칠하면 옆의 흰 칸이 사방이 막혀 혼자 갇힌다면, 그 칸은 칠할 수 없어요.',
  'ht-cut': '흰 칸은 모두 한 덩어리로 이어져야 해요. 칠하면 흰 칸이 둘로 끊어지는 칸은 흰 칸이에요.',
  'ht-assume': '한 칸을 칠한다고(또는 흰 칸이라고) 가정하고 추론을 이어 가 보세요. 모순이 나오면 반대쪽이 정답이에요.',
};

function trim(n: number, cells: number[], max: number): number[] {
  if (cells.length <= max) return cells;
  const a = cells[0];
  const d = (i: number) => Math.abs(Math.floor(i / n) - Math.floor(a / n)) + Math.abs((i % n) - (a % n));
  return cells.slice().sort((x, y) => d(x) - d(y) || x - y).slice(0, max);
}

function deduce(p: HitoriPuzzle, s: Step): Hint<HitoriMove> {
  const n = p.n;
  const cells = trim(n, s.cells, 6);
  const target = names(n, cells);
  const t = josa(target, '은', '는');
  const what = s.v === 1 ? '칠하세요' : '흰 칸이에요. 동그라미로 표시하세요';
  const num = (i: number) => p.grid[i];
  let l1: string, l3: string;
  switch (s.tech) {
    case 'ht-neighbor':
      l1 = `${cellName(n, s.focus[0])}의 칠한 칸 주변을 보세요.`;
      l3 = `${josa(cellName(n, s.focus[0]), '을', '를')} 칠했으니 맞닿은 ${t} 칠할 수 없어요. ${what}.`;
      break;
    case 'ht-dup':
      l1 = `${cellName(n, s.focus[0])}의 흰 칸 숫자 ${josaD(num(s.focus[0]), '을', '를')} 보세요.`;
      l3 = `${josa(cellName(n, s.focus[0]), '이', '가')} 흰 칸이라 같은 줄의 숫자 ${num(s.focus[0])}인 ${t} 남을 수 없어요. ${what}.`;
      break;
    case 'ht-triple':
      l1 = `${lineName(n, s.focus[0], s.focus[2])}에서 숫자 ${josaD(num(s.focus[0]), '이', '가')} 세 개 나란히 있는 곳을 보세요.`;
      l3 = `${names(n, s.focus)}의 ${num(s.focus[0])} 세 개 중 가운데는 흰 칸이어야 해요(가운데를 칠하면 양 끝이 모두 흰 칸이 되어 겹쳐요). 그래서 양 끝의 ${josa(target, '을', '를')} ${what}.`;
      break;
    case 'ht-sandwich':
      l1 = `${lineName(n, s.focus[0], s.focus[1])}에서 같은 숫자 사이에 낀 칸을 보세요.`;
      l3 = `${josa(target, '은', '는')} 숫자 ${num(s.focus[0])} 두 개(${names(n, s.focus)}) 사이에 끼어 있어요. 이 칸을 칠하면 양옆의 ${josaD(num(s.focus[0]), "이", "가")} 둘 다 흰 칸이 되어 겹치니 ${what}.`;
      break;
    case 'ht-pair':
      l1 = `${lineName(n, s.focus[0], s.focus[1])}에서 붙어 있는 숫자 ${num(s.focus[0])} 두 개를 보세요.`;
      l3 = `${names(n, s.focus)}의 ${num(s.focus[0])} 쌍은 둘 다 칠할 수 없으니 하나는 흰 칸이에요. 그러면 같은 줄의 다른 ${num(s.focus[0])}인 ${t} 남을 수 없어요. ${what}.`;
      break;
    case 'ht-isolate':
      l1 = `${cellName(n, s.focus[0])} 칸 주변을 보세요.`;
      l3 = `${josa(target, '을', '를')} 칠하면 ${josa(cellName(n, s.focus[0]), '이', '가')} 사방이 막혀 다른 흰 칸과 이어질 수 없어요. 그래서 ${t} ${what}.`;
      break;
    case 'ht-cut':
      l1 = `${target} 칸을 보세요. 흰 칸이 어떻게 이어지나요?`;
      l3 = `${josa(target, '을', '를')} 칠하면 흰 칸이 두 덩어리로 끊어져요. 그래서 ${t} ${what}.`;
      break;
    case 'ht-assume':
    default: {
      l1 = `${target} 칸을 보세요. 기본 추론만으로는 더 나아가지 않아요.`;
      const as = s.v === 1 ? '흰 칸이라고' : '칠한다고';
      l3 = `${josa(target, '을', '를')} ${as} 가정하고 추론을 이어 가면 ${REASON_KO[s.reason!]}. 그러니 ${t} ${s.v === 1 ? '칠해야 해요' : '흰 칸이에요. 동그라미로 표시하세요'}.`;
    }
  }
  const focus = s.focus.length ? s.focus : cells;
  const mark1: HintMark = { cells: focus };
  return {
    kind: 'deduction',
    level1: { text: l1, mark: mark1 },
    level2: { text: `${TECH_NAME[s.tech]}: ${METHOD[s.tech]}`, techniqueId: s.tech, mark: mark1 },
    level3: { text: l3, mark: { cells, pattern: s.focus }, apply: { t: 'set', cells, v: s.v === 1 ? 1 : 2 } },
  };
}

export function hitoriHint(rec: PuzzleRecord<HitoriPuzzle, HitoriSolution>, st: HitoriState): Hint<HitoriMove> | null {
  const p = rec.puzzle, sol = rec.solution, n = p.n;
  const wrong = st.cells.findIndex((v, i) => (v === 1 && sol[i] === 0) || (v === 2 && sol[i] === 1));
  if (wrong >= 0) {
    const r = Math.floor(wrong / n);
    const shaded = st.cells[wrong] === 1;
    return {
      kind: 'mistake',
      level1: { text: `판에 잘못 표시한 칸이 있어요. ${r + 1}행을 확인해 보세요.`, mark: { cells: Array.from({ length: n }, (_, c) => r * n + c) } },
      level2: { text: `${cellName(n, wrong)} 칸의 표시가 정답과 달라요.`, mark: { cells: [wrong] } },
      level3: {
        text: `${josa(cellName(n, wrong), '은', '는')} ${shaded ? '칠하면 안 되는 흰 칸이에요' : '흰 칸이 아니라 칠해야 하는 칸이에요'}. 표시를 지울게요.`,
        mark: { cells: [wrong] },
        apply: { t: 'set', cells: [wrong], v: 0 },
      },
    };
  }
  if (st.cells.every((v, i) => (v === 1 ? 1 : 0) === sol[i])) return null;
  const c = ctxOf(p);
  const k = knownFromState(p, st);
  const s = findStep(c, k);
  if (s && s.cells.length) return deduce(p, s);
  // 기법으로 찾을 수 없을 때(드묾): 정해지지 않은 칸 하나를 알려 준다
  const y = k.findIndex((v) => v === UNK);
  if (y < 0) return null;
  const v = sol[y];
  return {
    kind: 'deduction',
    level1: { text: `${cellName(n, y)} 칸을 보세요.`, mark: { cells: [y] } },
    level2: { text: '지금 표시에서는 한 단계 추론으로 정할 수 있는 칸이 없어요. 이 칸의 답을 알려 드릴게요.', mark: { cells: [y] } },
    level3: { text: `${josa(cellName(n, y), '은', '는')} ${v ? '칠하는 칸' : '흰 칸'}이에요.`, mark: { cells: [y] }, apply: { t: 'set', cells: [y], v: v ? 1 : 2 } },
  };
}
