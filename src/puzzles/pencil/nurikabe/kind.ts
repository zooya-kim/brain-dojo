/**
 * 누리카베 (Nurikabe)
 *
 * 등급 (logic.ts 의 사람 기법 솔버가 꼭 필요했던 가장 어려운 단계):
 *   R1 6×6   P1만 (완성된 섬 닫기, 두 섬 사이, 2×2 바다 금지, 섬 출구 하나, 먼 칸은 바다)
 *   R2 8×8   P2 필요 (닿을 수 없는 칸, 바다 출구 하나, 한 칸 남은 섬)
 *   R3 10×10 P3 필요 (섬 모양 따지기, 바다 끊김 방지)
 *   R4 12×12 P4 필요 (가정·모순, 깊이 1)
 *
 * 완성 판정: 칠한 칸(바다) 집합이 정답과 같으면 정답(표시하지 않은 칸은 섬으로 본다).
 * '다 채움(complete)'은 숫자 아닌 모든 칸을 칠하거나 점을 찍었을 때 — 그 전에 '정답 확인'을 누르면 오답으로 세지 않는다.
 */
import type { CheckResult, Grader, HintProvider, PlayModel, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import { countNuri, gradeNuri, isNuriSolution } from './logic';
import { nuriHint } from './text';
import type { NuriMove, NuriPuzzle, NuriSolution, NuriState } from './types';

const validator: Validator<NuriPuzzle, NuriSolution> = {
  countSolutions: (p, limit) => countNuri(p, limit),
  isSolution: (p, s) => isNuriSolution(p, s),
};

const grader: Grader<NuriPuzzle> = { grade: (p) => gradeNuri(p) };

const model: PlayModel<NuriPuzzle, NuriSolution, NuriState, NuriMove> = {
  init: (rec) => ({ cells: new Array(rec.puzzle.w * rec.puzzle.h).fill(0) }),
  apply: (st, m, rec) => {
    if (m?.t !== 'set' || !Array.isArray(m.cells) || ![0, 1, 2].includes(m.v)) return st;
    let next: number[] | null = null;
    for (const i of m.cells) {
      if (!Number.isInteger(i) || i < 0 || i >= st.cells.length || rec.puzzle.clues[i] > 0) continue;
      if (st.cells[i] === m.v) continue;
      next ??= st.cells.slice();
      next[i] = m.v;
    }
    return next ? { cells: next } : st;
  },
  check: (rec, st): CheckResult => {
    const correct = st.cells.every((v, i) => (v === 1 ? 1 : 0) === rec.solution[i]);
    const filled = st.cells.every((v, i) => rec.puzzle.clues[i] > 0 || v !== 0);
    return { complete: correct || filled, correct };
  },
  solved: (rec) => ({ cells: rec.solution.map((v, i) => (v === 1 ? 1 : rec.puzzle.clues[i] > 0 ? 0 : 2)) }),
};

const hints: HintProvider<NuriPuzzle, NuriSolution, NuriState, NuriMove> = { next: nuriHint };

export const def: BrainDef = {
  type: 'nurikabe',
  nameKo: '누리카베',
  rulesKo: [
    '칸을 칠해 바다를 만들고, 남은 흰 칸은 섬이 됩니다. 숫자는 그 숫자가 들어 있는 섬의 칸 수이고, 섬마다 숫자가 정확히 하나 있습니다.',
    '칠한 칸(바다)은 모두 가로·세로로 이어진 한 덩어리여야 하고, 2×2로 뭉친 바다는 없습니다.',
    '칸을 누를 때마다 빈칸 → 칠하기 → 점(섬으로 확정) → 빈칸으로 바뀝니다. 누른 채 끌면 처음 고른 표시로 여러 칸을 칠하고, 마우스 오른쪽 버튼은 점입니다.',
    '칠한 칸이 정답과 같아지는 순간 완성됩니다(점은 메모용이라 찍지 않아도 돼요).',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
