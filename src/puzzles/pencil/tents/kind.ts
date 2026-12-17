/**
 * 텐트: 나무마다 위·아래·왼쪽·오른쪽 옆에 텐트 하나(1:1 짝). 텐트끼리는 대각선으로도 닿지 않고, 행·열 숫자는 그 줄의 텐트 수.
 *
 * 등급 (logic.ts 의 사람 기법 솔버, 꼭 필요했던 가장 어려운 단계):
 *   R1 6×6   P1만 (나무와 먼 칸, 텐트 둘레, 0 줄·다 찬 줄, 남은 칸 = 남은 텐트, 나무 옆 한 칸)
 *   R2 8×8   P2 필요 (줄 칸 나누기, 막는 칸)
 *   R3 10×10 P3 필요 (짝 정해진 나무, 1:1 짝짓기), P4 없음
 *   R4 15×15 P4 필요 (가정·모순)
 */
import { josa } from '../../../core/korean';
import type { CheckResult, Grader, GradeResult, Hint, HintMark, HintProvider, PlayModel, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import {
  cellName, checkSolution, findSolutions, geoOf, GRASS, logicSolve, nextStep, solverCells, type Step, TECH, type TechId, TENT, UNK, unitKey, wellFormed,
} from './logic';
import type { TnMove, TnPuzzle, TnSolution, TnState } from './types';

const validator: Validator<TnPuzzle, TnSolution> = {
  countSolutions: (p, limit) => (wellFormed(p) ? findSolutions(p, limit).length : 0),
  isSolution: (p, s) => wellFormed(p) && checkSolution(p, s),
};

export function gradeTrace(steps: Step[]): GradeResult {
  const counts: Record<string, number> = {};
  let tier = 1;
  let score = 0;
  for (const s of steps) {
    counts[s.tech] = (counts[s.tech] ?? 0) + 1;
    tier = Math.max(tier, s.level);
    score += TECH[s.tech].w;
  }
  const ids = (Object.keys(TECH) as TechId[]).filter((t) => TECH[t].level === tier && counts[t]);
  const hardest = ids.reduce((a, b) => (counts[b] > counts[a] ? b : a), ids[0]);
  return { tier: tier as GradeResult['tier'], hardest, techniqueCounts: counts, score };
}

const grader: Grader<TnPuzzle> = {
  grade: (p) => {
    if (!wellFormed(p)) return null;
    const tr = logicSolve(p, 4);
    return tr.solved ? gradeTrace(tr.steps) : null;
  },
};

const treeSet = new WeakMap<object, Set<number>>();
const treesOf = (p: TnPuzzle) => {
  let s = treeSet.get(p);
  if (!s) { s = new Set(p.trees); treeSet.set(p, s); }
  return s;
};

const model: PlayModel<TnPuzzle, TnSolution, TnState, TnMove> = {
  init: (rec) => ({ cells: new Array(rec.puzzle.n * rec.puzzle.n).fill(UNK) }),
  apply: (st, m, rec) => {
    const N = rec.puzzle.n * rec.puzzle.n;
    const trees = treesOf(rec.puzzle);
    const okCell = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < N && !trees.has(i as number);
    if (m?.t === 'tap') {
      if (!okCell(m.i)) return st;
      const cells = st.cells.slice();
      cells[m.i] = (cells[m.i] + 1) % 3;
      return { cells };
    }
    if (m?.t === 'set' && Array.isArray(m.items)) {
      let cells: number[] | null = null;
      for (const it of m.items) {
        if (!it || !okCell(it.i) || ![UNK, TENT, GRASS].includes(it.v)) continue;
        if ((cells ?? st.cells)[it.i] === it.v) continue;
        cells ??= st.cells.slice();
        cells[it.i] = it.v;
      }
      return cells ? { cells } : st;
    }
    return st;
  },
  check: (rec, st): CheckResult => {
    const tents = st.cells.filter((v) => v === TENT).length;
    const correct = st.cells.every((v, i) => (v === TENT) === (rec.solution[i] === '1'));
    return { complete: tents === rec.puzzle.trees.length, correct };
  },
  solved: (rec) => {
    const trees = treesOf(rec.puzzle);
    return { cells: [...rec.solution].map((ch, i) => (trees.has(i) ? UNK : ch === '1' ? TENT : GRASS)) };
  },
};

function describe(p: TnPuzzle, step: Step): Hint<TnMove> {
  const g = geoOf(p);
  const units = step.units.map((u) => unitKey(g, u));
  const m1: HintMark = units.length ? { units } : { cells: step.cells };
  const info = TECH[step.tech];
  const items = [...step.tents.map((i) => ({ i, v: TENT })), ...step.grass.map((i) => ({ i, v: GRASS }))];
  return {
    kind: 'deduction',
    level1: { text: step.look, mark: m1 },
    level2: { text: `${info.name}: ${info.desc}`, techniqueId: step.tech, mark: { ...m1, pattern: step.cells } },
    level3: {
      text: step.why,
      mark: { units, pattern: step.cells, place: items.map(({ i, v }) => ({ cell: i, value: v })) },
      apply: { t: 'set', items },
    },
  };
}

export function mistakeHint(rec: { puzzle: TnPuzzle; solution: TnSolution }, st: TnState): Hint<TnMove> | null {
  const { n } = rec.puzzle;
  const wrongTent = st.cells.findIndex((v, i) => v === TENT && rec.solution[i] !== '1');
  if (wrongTent >= 0) {
    const r = Math.floor(wrongTent / n);
    const nm = cellName(n, wrongTent);
    return {
      kind: 'mistake',
      level1: { text: `${r + 1}행에 잘못 놓은 텐트가 있어요.`, mark: { units: [`r${r}`] } },
      level2: { text: `${nm}의 텐트가 정답과 달라요.`, mark: { cells: [wrongTent] } },
      level3: { text: `${nm}의 텐트를 지우세요.`, mark: { cells: [wrongTent] }, apply: { t: 'set', items: [{ i: wrongTent, v: UNK }] } },
    };
  }
  const wrongGrass = st.cells.findIndex((v, i) => v === GRASS && rec.solution[i] === '1');
  if (wrongGrass >= 0) {
    const r = Math.floor(wrongGrass / n);
    const nm = cellName(n, wrongGrass);
    return {
      kind: 'mistake',
      level1: { text: `${r + 1}행에 텐트가 들어가야 하는데 풀밭으로 표시한 칸이 있어요.`, mark: { units: [`r${r}`] } },
      level2: { text: `${josa(nm, '은', '는')} 풀밭이 아니라 텐트 자리예요.`, mark: { cells: [wrongGrass] } },
      level3: { text: `${nm}의 풀밭 표시를 지우세요.`, mark: { cells: [wrongGrass] }, apply: { t: 'set', items: [{ i: wrongGrass, v: UNK }] } },
    };
  }
  return null;
}

const hints: HintProvider<TnPuzzle, TnSolution, TnState, TnMove> = {
  next: (rec, st) => {
    const mis = mistakeHint(rec, st);
    if (mis) return mis;
    if (model.check(rec, st).correct) return null;
    const g = geoOf(rec.puzzle);
    const step = nextStep(g, solverCells(g, st.cells), 4);
    return step ? describe(rec.puzzle, step) : null;
  },
};

export const def: BrainDef = {
  type: 'tents',
  nameKo: '텐트',
  rulesKo: [
    '나무마다 텐트를 하나씩, 나무 바로 옆(위·아래·왼쪽·오른쪽)에 놓습니다. 나무와 텐트는 1:1로 짝을 지어요.',
    '텐트끼리는 가로·세로·대각선 어느 쪽으로도 붙을 수 없어요. 판 위·왼쪽의 숫자는 그 열·행에 놓을 텐트 수예요.',
    '칸을 누를 때마다 빈칸 → 텐트 → 풀밭 → 빈칸으로 바뀝니다. 풀밭은 "텐트 없음" 메모예요(채점하지 않아요). 드래그하면 풀밭을 이어서 칠하고(풀밭에서 시작하면 지우기), 마우스 오른쪽 버튼은 바로 풀밭입니다.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
