/**
 * 스타 배틀 (★N): n×n 판이 n개 영역으로 나뉜다. 모든 행·열·영역에 별 k개, 별끼리는 대각선으로도 닿지 않는다.
 *
 * 등급 (logic.ts 의 사람 기법 솔버, 꼭 필요했던 가장 어려운 단계):
 *   R1 6×6 ★1   P1만 (별 주변 지우기, 다 찬 줄, 남은 칸 = 남은 별, 한 줄에 갇힌 영역)
 *   R2 8×8 ★1   P2 필요 (N개 영역이 N줄 차지, 막는 칸)
 *   R3 10×10 ★2 P3 필요 (2×2 블록 세기), P4 없음
 *   R4 10×10 ★2 P4 필요 (가정·모순)
 */
import { josa } from '../../../core/korean';
import type { CheckResult, Grader, GradeResult, Hint, HintMark, HintProvider, PlayModel, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import {
  cellName, checkSolution, DOT, findSolutions, geoOf, logicSolve, nextStep, STAR, type Step, TECH, type TechId, UNK, unitKey, wellFormed,
} from './logic';
import type { SbMove, SbPuzzle, SbSolution, SbState } from './types';

const validator: Validator<SbPuzzle, SbSolution> = {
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
  // 가장 어려운 단계의 기법 중 가장 많이 쓴 것 (같으면 기법 목록 순서)
  const ids = (Object.keys(TECH) as TechId[]).filter((t) => TECH[t].level === tier && counts[t]);
  const hardest = ids.reduce((a, b) => (counts[b] > counts[a] ? b : a), ids[0]);
  return { tier: tier as GradeResult['tier'], hardest, techniqueCounts: counts, score };
}

const grader: Grader<SbPuzzle> = {
  grade: (p) => {
    if (!wellFormed(p)) return null;
    const tr = logicSolve(p, 4);
    if (!tr.solved) return null;
    return gradeTrace(tr.steps);
  },
};

const model: PlayModel<SbPuzzle, SbSolution, SbState, SbMove> = {
  init: (rec) => ({ cells: new Array(rec.puzzle.n * rec.puzzle.n).fill(UNK) }),
  apply: (st, m, rec) => {
    const N = rec.puzzle.n * rec.puzzle.n;
    if (m?.t === 'tap') {
      if (!Number.isInteger(m.i) || m.i < 0 || m.i >= N) return st;
      const cells = st.cells.slice();
      cells[m.i] = (cells[m.i] + 1) % 3;
      return { cells };
    }
    if (m?.t === 'set' && Array.isArray(m.items)) {
      let cells: number[] | null = null;
      for (const it of m.items) {
        if (!it || !Number.isInteger(it.i) || it.i < 0 || it.i >= N || ![UNK, STAR, DOT].includes(it.v)) continue;
        if ((cells ?? st.cells)[it.i] === it.v) continue;
        cells ??= st.cells.slice();
        cells[it.i] = it.v;
      }
      return cells ? { cells } : st;
    }
    return st;
  },
  check: (rec, st): CheckResult => {
    const { n, k } = rec.puzzle;
    const stars = st.cells.filter((v) => v === STAR).length;
    const correct = st.cells.every((v, i) => (v === STAR) === (rec.solution[i] === '1'));
    return { complete: stars === n * k, correct };
  },
  solved: (rec) => ({ cells: [...rec.solution].map((ch) => (ch === '1' ? STAR : DOT)) }),
};

function describe(p: SbPuzzle, step: Step): Hint<SbMove> {
  const g = geoOf(p);
  const units = step.units.map((u) => unitKey(g, u));
  const m1: HintMark = units.length ? { units } : { cells: step.cells };
  const info = TECH[step.tech];
  const items = [...step.stars.map((i) => ({ i, v: STAR })), ...step.dots.map((i) => ({ i, v: DOT }))];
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

export function mistakeHint(rec: { puzzle: SbPuzzle; solution: SbSolution }, st: SbState): Hint<SbMove> | null {
  const { n } = rec.puzzle;
  const wrongStar = st.cells.findIndex((v, i) => v === STAR && rec.solution[i] !== '1');
  if (wrongStar >= 0) {
    const r = Math.floor(wrongStar / n);
    const nm = cellName(n, wrongStar);
    return {
      kind: 'mistake',
      level1: { text: `${r + 1}행에 잘못 놓은 별이 있어요.`, mark: { units: [`r${r}`] } },
      level2: { text: `${nm}의 별이 정답과 달라요.`, mark: { cells: [wrongStar] } },
      level3: { text: `${nm}의 별을 지우세요.`, mark: { cells: [wrongStar] }, apply: { t: 'set', items: [{ i: wrongStar, v: UNK }] } },
    };
  }
  const wrongDot = st.cells.findIndex((v, i) => v === DOT && rec.solution[i] === '1');
  if (wrongDot >= 0) {
    const r = Math.floor(wrongDot / n);
    const nm = cellName(n, wrongDot);
    return {
      kind: 'mistake',
      level1: { text: `${r + 1}행에 별이 들어가야 하는데 점을 찍은 칸이 있어요.`, mark: { units: [`r${r}`] } },
      level2: { text: `${josa(nm, '은', '는')} 점이 아니라 별 자리예요.`, mark: { cells: [wrongDot] } },
      level3: { text: `${nm}의 점을 지우세요.`, mark: { cells: [wrongDot] }, apply: { t: 'set', items: [{ i: wrongDot, v: UNK }] } },
    };
  }
  return null;
}

const hints: HintProvider<SbPuzzle, SbSolution, SbState, SbMove> = {
  next: (rec, st) => {
    const mis = mistakeHint(rec, st);
    if (mis) return mis;
    if (model.check(rec, st).correct) return null;
    const step = nextStep(geoOf(rec.puzzle), st.cells.slice(), 4);
    return step ? describe(rec.puzzle, step) : null;
  },
};

export const def: BrainDef = {
  type: 'starbattle',
  nameKo: '스타 배틀',
  rulesKo: [
    '판은 굵은 선으로 판 크기만큼의 영역으로 나뉘어 있어요. 모든 행, 모든 열, 모든 영역에 별을 정해진 개수(★1이면 1개, ★2면 2개)만큼 놓습니다.',
    '별끼리는 가로·세로·대각선 어느 쪽으로도 붙을 수 없어요.',
    '칸을 누를 때마다 빈칸 → 별 → 점 → 빈칸으로 바뀝니다. 점은 "별 없음" 메모예요(채점하지 않아요). 드래그하면 점을 이어서 찍고(점에서 시작하면 지우기), 마우스 오른쪽 버튼은 바로 점을 찍습니다.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
