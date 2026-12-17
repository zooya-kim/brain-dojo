/** 누리카베 힌트·해설 문장 */
import { josa } from '../../../core/korean';
import type { GradeResult, Hint, HintMark, PuzzleRecord } from '../../../core/types';
import {
  cellName, ctxOf, findStep, REASON_KO, TECH_LEVEL, TECH_NAME, UNK, whiteComps,
  type Known, type Step, type TechId,
} from './logic';
import type { NuriMove, NuriPuzzle, NuriSolution, NuriState } from './types';

const LEVEL_KO = { 1: '기본', 2: '중급', 3: '고급', 4: '가정' } as const;

export function explain(p: NuriPuzzle, g: GradeResult): string {
  const used = (Object.keys(g.techniqueCounts) as TechId[])
    .sort((a, b) => TECH_LEVEL[a] - TECH_LEVEL[b])
    .map((id) => `${TECH_NAME[id]} ${g.techniqueCounts[id]}번`);
  const isl = p.clues.filter((v) => v > 0).length;
  return `${p.w}×${p.h} 판, 섬 ${isl}개. 가장 어려운 단계는 ‘${TECH_NAME[g.hardest as TechId]}’(${LEVEL_KO[g.tier]})이에요. 쓰인 기법: ${used.join(', ')}.`;
}

/** 플레이어 표시 → 솔버 상태 (점 = 섬, 숫자 칸 = 섬) */
export function knownFromState(p: NuriPuzzle, st: NuriState): Known {
  const k = new Int8Array(p.w * p.h).fill(UNK);
  for (let i = 0; i < k.length; i++) {
    if (p.clues[i] > 0 || st.cells[i] === 2) k[i] = 0;
    else if (st.cells[i] === 1) k[i] = 1;
  }
  return k;
}

const names = (w: number, cells: number[]) => {
  const s = cells.slice(0, 3).map((i) => cellName(w, i)).join(', ');
  return cells.length > 3 ? `${s} 등 ${cells.length}칸` : s;
};
const clueTxt = (p: NuriPuzzle, cell: number) => `${cellName(p.w, cell)}의 숫자 ${p.clues[cell]}`;

/** 한 번에 너무 많은 칸을 정하지 않도록 첫 칸에서 가까운 칸 몇 개만 남긴다 */
function trim(w: number, cells: number[], max: number): number[] {
  if (cells.length <= max) return cells;
  const a = cells[0];
  const d = (i: number) => Math.abs(Math.floor(i / w) - Math.floor(a / w)) + Math.abs((i % w) - (a % w));
  return cells.slice().sort((x, y) => d(x) - d(y) || x - y).slice(0, max);
}

const METHOD: Record<TechId, string> = {
  'nk-complete': '섬이 숫자만큼 다 찼으면 더 자랄 수 없으니, 섬에 맞닿은 칸은 모두 바다(칠한 칸)예요.',
  'nk-between': '서로 다른 숫자의 섬 두 개에 함께 닿는 칸이 섬이 되면 두 섬이 합쳐져요. 그래서 바다예요.',
  'nk-pool': '바다는 2×2 덩어리를 만들 수 없어요. 2×2 안에서 세 칸이 바다면 남은 한 칸은 섬이에요.',
  'nk-exit': '아직 덜 자란 섬(또는 숫자와 아직 이어지지 않은 흰 칸)이 뻗어 나갈 수 있는 칸이 하나뿐이면 그 칸은 섬이에요.',
  'nk-far': '어느 숫자에서든 가로·세로로 세어 남은 칸 수보다 멀리 있는 칸에는 섬이 닿을 수 없어요. 그런 칸은 바다예요.',
  'nk-unreach': '바다와 다른 섬을 피해 길을 따라 세어 보면, 어떤 섬도 남은 칸 수로 닿을 수 없는 칸이 있어요. 그 칸은 바다예요.',
  'nk-sea-exit': '바다는 모두 한 덩어리로 이어져야 해요. 바다 조각이 빠져나갈 칸이 하나뿐이면 그 칸도 바다예요.',
  'nk-two-ways': '한 칸만 더 자라면 되는 섬은 갈 수 있는 후보 칸이 정해져 있어요. 후보가 하나뿐이면 그 칸이 섬이고, 모든 후보에 함께 닿는 칸은 어느 쪽이든 섬 둘레가 되어 바다예요.',
  'nk-enum': '섬이 숫자만큼 자랄 수 있는 모양을 모두 따져 보세요. 모든 모양에 들어가는 칸은 섬, 모든 모양의 둘레가 되는 칸이나 어떤 섬의 모양에도 들어가지 않는 칸은 바다예요.',
  'nk-sea-cut': '이 칸이 섬(흰 칸)이 되면 바다가 두 덩어리로 끊어지는 칸은 바다여야 해요.',
  'nk-assume': '한 칸을 칠한다고(또는 섬이라고) 가정하고 기본 추론을 이어 가 보세요. 모순이 나오면 반대쪽이 정답이에요.',
};

function deduce(p: NuriPuzzle, s: Step): Hint<NuriMove> {
  const w = p.w;
  const cells = s.tech === 'nk-complete' ? s.cells : trim(w, s.cells, 6);
  const what = s.v === 1 ? '바다예요. 칠하세요' : '섬이에요. 점으로 표시하세요';
  const target = names(w, cells);
  const t = josa(target, '은', '는');
  let l1: string;
  let l3: string;
  switch (s.tech) {
    case 'nk-complete':
      l1 = `${clueTxt(p, s.clue!)} 섬을 보세요.`;
      l3 = p.clues[s.clue!] === 1
        ? `${josa(clueTxt(p, s.clue!), '은', '는')} 그 칸 하나로 이미 완성된 섬이에요. 그래서 맞닿은 ${t} ${what}.`
        : `${josa(clueTxt(p, s.clue!), '은', '는')} 이미 ${p.clues[s.clue!]}칸을 다 채웠어요. 그래서 맞닿은 ${t} ${what}.`;
      break;
    case 'nk-between':
      l1 = `${cellName(w, cells[0])} 칸 주변을 보세요.`;
      l3 = `${josa(cellName(w, cells[0]), '은', '는')} ${clueTxt(p, s.clue!)} 섬과 ${clueTxt(p, s.clue2!)} 섬에 함께 닿아 있어요. 섬이 되면 두 섬이 합쳐지니 ${what}.`;
      break;
    case 'nk-pool':
      l1 = `${names(w, s.focus)} 근처의 2×2 칸을 보세요.`;
      l3 = `${josa(names(w, s.focus), '이', '가')} 이미 바다라서 ${josa(target, '을', '를')} 칠하면 2×2 바다가 돼요. 그래서 ${t} ${what}.`;
      break;
    case 'nk-exit':
      if (s.variant === 'island') {
        l1 = `${clueTxt(p, s.clue!)} 섬을 보세요.`;
        l3 = `${josa(clueTxt(p, s.clue!), '은', '는')} 아직 ${s.count}칸이 모자란데, 뻗어 나갈 수 있는 칸이 ${target} 하나뿐이에요. 그래서 ${t} ${what}.`;
      } else {
        l1 = `${names(w, s.focus)}의 흰 칸을 보세요.`;
        l3 = `${josa(names(w, s.focus), '은', '는')} 아직 어느 숫자와도 이어지지 않았어요. 이어지려면 나갈 수 있는 칸이 ${target} 하나뿐이라 ${t} ${what}.`;
      }
      break;
    case 'nk-far':
      l1 = `${cellName(w, cells[0])} 부근을 보세요. 가까운 숫자가 있나요?`;
      l3 = `${t} 어느 숫자에서 세어도 남은 칸 수보다 멀어서 섬이 닿을 수 없어요. 그래서 ${what}.`;
      break;
    case 'nk-unreach':
      l1 = `${cellName(w, cells[0])} 부근을 보세요.`;
      l3 = `바다와 다른 섬을 피해 길을 따라 세어 보면 ${t} 어떤 섬도 남은 칸 수로 닿을 수 없어요. 그래서 ${what}.`;
      break;
    case 'nk-sea-exit': {
      const piece = s.focus.length <= 3 ? `${names(w, s.focus)}의 바다` : `${cellName(w, s.focus[0])}부터 이어진 ${s.focus.length}칸짜리 바다`;
      l1 = `${target} 칸 주변의 바다를 보세요.`;
      l3 = `${josa(piece, '은', '는')} 빠져나갈 칸이 ${target} 하나뿐이에요. 바다가 끊기지 않으려면 ${t} ${what}.`;
      break;
    }
      break;
    case 'nk-two-ways': {
      l1 = `${clueTxt(p, s.clue!)} 섬을 보세요. 한 칸만 더 필요해요.`;
      const cand = s.alt ?? [];
      l3 = s.variant === 'single'
        ? `${josa(clueTxt(p, s.clue!), '은', '는')} 한 칸만 더 자라면 되는데, 다른 흰 칸과 붙지 않고 갈 수 있는 칸은 ${target} 하나뿐이에요. 그래서 ${t} ${what}.`
        : `${josa(clueTxt(p, s.clue!), '은', '는')} 한 칸만 더 자라면 되고 후보는 ${josa(names(w, cand), '이에요', '예요')}. 어느 후보를 골라도 ${t} 완성된 섬에 맞닿으니 ${what}.`;
      break;
    }
    case 'nk-enum':
      if (s.variant === 'none') {
        l1 = `${cellName(w, cells[0])} 부근을 보세요. 이 칸에 올 수 있는 섬이 있나요?`;
        l3 = `모든 덜 자란 섬이 자랄 수 있는 모양을 따져 보면 ${t} 어떤 섬의 모양에도 들어가지 않아요. 그래서 ${what}.`;
      } else {
        l1 = `${clueTxt(p, s.clue!)} 섬을 보세요.`;
        const shapes = s.count === 1
          ? `${josa(clueTxt(p, s.clue!), '이', '가')} 완성될 수 있는 모양은 한 가지뿐이고,`
          : `${josa(clueTxt(p, s.clue!), '이', '가')} 완성될 수 있는 모양 ${s.count}가지를 모두 따져 보면`;
        l3 = s.variant === 'in'
          ? `${shapes} ${t} 언제나 섬에 들어가요. 그래서 ${what}.`
          : `${shapes} ${t} 언제나 섬 바로 옆이에요. 그래서 ${what}.`;
      }
      break;
    case 'nk-sea-cut':
      l1 = `${cellName(w, cells[0])} 칸을 보세요. 바다가 어떻게 이어지나요?`;
      l3 = `${josa(target, '을', '를')} 섬으로 두면 바다가 두 덩어리로 끊어져요. 그래서 ${t} ${what}.`;
      break;
    case 'nk-assume':
    default: {
      l1 = `${cellName(w, cells[0])} 칸을 보세요. 기본 추론만으로는 더 나아가지 않아요.`;
      const as = s.v === 1 ? '섬이라고' : '칠한다고';
      l3 = `${josa(target, '을', '를')} ${as} 가정하고 추론을 이어 가면 ${REASON_KO[s.reason!]}. 그러니 ${t} ${what}.`;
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

export function nuriHint(rec: PuzzleRecord<NuriPuzzle, NuriSolution>, st: NuriState): Hint<NuriMove> | null {
  const p = rec.puzzle, sol = rec.solution;
  const w = p.w;
  const wrong = st.cells.findIndex((v, i) => p.clues[i] === 0 && ((v === 1 && sol[i] === 0) || (v === 2 && sol[i] === 1)));
  if (wrong >= 0) {
    const r = Math.floor(wrong / w);
    const shaded = st.cells[wrong] === 1;
    return {
      kind: 'mistake',
      level1: { text: `판에 잘못 표시한 칸이 있어요. ${r + 1}행을 확인해 보세요.`, mark: { cells: Array.from({ length: w }, (_, c) => r * w + c) } },
      level2: { text: `${cellName(w, wrong)} 칸의 표시가 정답과 달라요.`, mark: { cells: [wrong] } },
      level3: {
        text: `${josa(cellName(w, wrong), '은', '는')} ${shaded ? '칠하면 안 되는 칸(섬)이에요' : '섬이 아니라 바다예요'}. 표시를 지울게요.`,
        mark: { cells: [wrong] },
        apply: { t: 'set', cells: [wrong], v: 0 },
      },
    };
  }
  if (st.cells.every((v, i) => (v === 1 ? 1 : 0) === sol[i])) return null;
  const c = ctxOf(p);
  const k = knownFromState(p, st);
  const wi = whiteComps(c, k);
  const s = findStep(c, k, wi);
  if (s && !s.bad && s.cells.length) return deduce(p, s);
  // 기법으로 찾을 수 없을 때(드묾): 정해지지 않은 칸 하나를 알려 준다
  const x = k.findIndex((v, i) => v === UNK && c.nb[i].some((y) => k[y] !== UNK));
  const y = x >= 0 ? x : k.indexOf(UNK);
  if (y < 0) return null;
  const v = sol[y];
  return {
    kind: 'deduction',
    level1: { text: `${cellName(w, y)} 칸을 보세요.`, mark: { cells: [y] } },
    level2: { text: '지금 표시에서는 한 단계 추론으로 정할 수 있는 칸이 없어요. 이 칸의 답을 알려 드릴게요.', mark: { cells: [y] } },
    level3: { text: `${josa(cellName(w, y), '은', '는')} ${v ? '바다(칠한 칸)' : '섬(점)'}예요.`, mark: { cells: [y] }, apply: { t: 'set', cells: [y], v: v ? 1 : 2 } },
  };
}
