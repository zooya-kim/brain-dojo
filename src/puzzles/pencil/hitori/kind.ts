/**
 * 히토리 (Hitori)
 *
 * 등급 (logic.ts 의 사람 기법 솔버가 꼭 필요했던 가장 어려운 단계):
 *   R1 5×5   P1만 (칠한 칸 옆은 흰 칸, 흰 칸과 같은 숫자 칠하기, 세 개 연속, 샌드위치)
 *   R2 7×7   P2 필요 (짝 제거, 고립 방지)
 *   R3 9×9   P3 필요 (흰 칸 연결성)
 *   R4 12×12 P4 필요 (가정·모순) 또는 P3가 6번 이상 꼭 필요한 큰 판
 *
 * 완성 판정: 칠한 칸 집합이 정답과 같으면 정답(표시하지 않은 칸은 흰 칸으로 본다).
 * '다 채움(complete)'은 같은 숫자가 겹치는 모든 칸을 칠하거나 동그라미했을 때.
 */
import type { CheckResult, Grader, HintProvider, PlayModel, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import { countHitori, ctxOf, gradeHitori, isHitoriSolution } from './logic';
import { hitoriHint } from './text';
import type { HitoriMove, HitoriPuzzle, HitoriSolution, HitoriState } from './types';

const validator: Validator<HitoriPuzzle, HitoriSolution> = {
  countSolutions: (p, limit) => countHitori(p, limit),
  isSolution: (p, s) => isHitoriSolution(p, s),
};

const grader: Grader<HitoriPuzzle> = { grade: (p) => gradeHitori(p) };

const model: PlayModel<HitoriPuzzle, HitoriSolution, HitoriState, HitoriMove> = {
  init: (rec) => ({ cells: new Array(rec.puzzle.n * rec.puzzle.n).fill(0) }),
  apply: (st, m) => {
    if (m?.t !== 'set' || !Array.isArray(m.cells) || ![0, 1, 2].includes(m.v)) return st;
    let next: number[] | null = null;
    for (const i of m.cells) {
      if (!Number.isInteger(i) || i < 0 || i >= st.cells.length || st.cells[i] === m.v) continue;
      next ??= st.cells.slice();
      next[i] = m.v;
    }
    return next ? { cells: next } : st;
  },
  check: (rec, st): CheckResult => {
    const correct = st.cells.every((v, i) => (v === 1 ? 1 : 0) === rec.solution[i]);
    const c = ctxOf(rec.puzzle);
    const filled = st.cells.every((v, i) => v !== 0 || !c.same[i].length);
    return { complete: correct || filled, correct };
  },
  solved: (rec) => ({ cells: rec.solution.map((v) => (v === 1 ? 1 : 0)) }),
};

const hints: HintProvider<HitoriPuzzle, HitoriSolution, HitoriState, HitoriMove> = { next: hitoriHint };

export const def: BrainDef = {
  type: 'hitori',
  nameKo: '히토리',
  rulesKo: [
    '몇 칸을 칠해서, 칠하지 않은 칸에는 같은 행·같은 열에 같은 숫자가 두 번 나오지 않게 하세요.',
    '칠한 칸끼리는 가로·세로로 붙을 수 없고, 칠하지 않은 칸은 모두 가로·세로로 이어진 한 덩어리여야 합니다.',
    '같은 행이나 열에 같은 숫자가 없는 칸은 칠하지 않습니다.',
    '칸을 누를 때마다 빈칸 → 칠하기 → 동그라미(흰 칸 확정) → 빈칸으로 바뀝니다. 누른 채 끌면 처음 고른 표시로 여러 칸을 칠하고, 마우스 오른쪽 버튼은 동그라미입니다.',
    '칠한 칸이 정답과 같아지는 순간 완성됩니다(동그라미는 메모용이에요).',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
