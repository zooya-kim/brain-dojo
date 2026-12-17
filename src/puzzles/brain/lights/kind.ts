/**
 * 라이트 아웃: 칸을 누르면 그 칸과 이웃(상하좌우, 변형은 대각선)의 불이 바뀐다. 모두 끄면 완성.
 *
 * 등급 (판 모양으로 정해지고, 최소 누르기 횟수가 범위 안이어야 한다):
 *   R1 3×3 기본          최소 3~5번
 *   R2 4×4 기본          최소 5~8번
 *   R3 5×5 기본          최소 7~12번
 *   R4 5×5 변형 (대각선 X 모양 또는 3단계 밝기)  최소 8~14번
 *
 * 해의 유일성: 몇 번을 누르든 모두 끄면 정답으로 인정하는 이동형 퍼즐이므로,
 * countSolutions 는 "풀 수 있고 저장된 최소 횟수가 GF(p) 계산으로 구한 진짜 최소와 같다"면 1 을 돌려준다.
 */
import type { CheckResult, Grader, GradeResult, Hint, HintProvider, PlayModel, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../common/def';
import { cellName, isDark, minSolve, press, specOf } from './logic';
import type { LightsMove, LightsPuzzle, LightsSolution, LightsState } from './types';


export const RANGES: Record<Round, [number, number]> = { 1: [3, 5], 2: [5, 8], 3: [7, 12], 4: [8, 14] };

export function tierOf(p: LightsPuzzle): Round | null {
  const plain = p.mode === 'plus' && p.states === 2;
  if (p.size === 3 && plain) return 1;
  if (p.size === 4 && plain) return 2;
  if (p.size === 5 && plain) return 3;
  if (p.size === 5 && !plain) return 4;
  return null;
}

const wellFormed = (p: LightsPuzzle) =>
  [3, 4, 5].includes(p.size) && (p.mode === 'plus' || p.mode === 'x') && (p.states === 2 || p.states === 3) &&
  Array.isArray(p.board) && p.board.length === p.size * p.size && p.board.every((v) => Number.isInteger(v) && v >= 0 && v < p.states);

const validator: Validator<LightsPuzzle, LightsSolution> = {
  countSolutions: (p) => {
    if (!wellFormed(p) || isDark(p.board)) return 0;
    const m = minSolve(specOf(p), p.board);
    return m && m.total === p.minPresses ? 1 : 0;
  },
  isSolution: (p, s) => {
    if (!wellFormed(p) || !Array.isArray(s) || s.length !== p.minPresses) return false;
    let b = p.board;
    for (const i of s) {
      if (!Number.isInteger(i) || i < 0 || i >= b.length) return false;
      b = press(specOf(p), b, i);
    }
    return isDark(b);
  },
};

const grader: Grader<LightsPuzzle> = {
  grade: (p): GradeResult | null => {
    if (!wellFormed(p)) return null;
    const tier = tierOf(p);
    const m = minSolve(specOf(p), p.board);
    if (!tier || !m) return null;
    const [lo, hi] = RANGES[tier];
    if (m.total < lo || m.total > hi) return null;
    const lit = p.board.filter((v) => v > 0).length;
    return {
      tier,
      hardest: `${p.mode}-${p.states}`,
      techniqueCounts: { presses: m.total },
      // 최소 횟수가 클수록, 켜진 칸이 적을수록(단서가 적어 막막함) 어렵다
      score: m.total * 100 + (p.size * p.size - lit),
    };
  },
};

const model: PlayModel<LightsPuzzle, LightsSolution, LightsState, LightsMove> = {
  init: (rec) => ({ board: rec.puzzle.board.slice(), presses: [] }),
  apply: (st, m, rec) => {
    if (m?.t !== 'press' || !Number.isInteger(m.i) || m.i < 0 || m.i >= st.board.length) return st;
    return { board: press(specOf(rec.puzzle), st.board, m.i), presses: [...st.presses, m.i] };
  },
  check: (_rec, st): CheckResult => {
    const done = isDark(st.board);
    return { complete: done, correct: done };
  },
  solved: (rec) => {
    let b = rec.puzzle.board.slice();
    for (const i of rec.solution) b = press(specOf(rec.puzzle), b, i);
    return { board: b, presses: rec.solution.slice() };
  },
};

const rowCells = (size: number, r: number) => Array.from({ length: size }, (_, c) => r * size + c);

const hints: HintProvider<LightsPuzzle, LightsSolution, LightsState, LightsMove> = {
  next: (rec, st): Hint<LightsMove> | null => {
    const p = rec.puzzle;
    if (isDark(st.board)) return null;
    const m = minSolve(specOf(p), st.board);
    if (!m) return null;
    const i = m.counts.findIndex((c) => c > 0);
    const r = Math.floor(i / p.size);
    const times = m.counts[i];
    const method = p.mode === 'x'
      ? '대각선 판은 체스판처럼 두 무리(흰 칸·검은 칸)로 나뉘어 서로 영향을 주지 않아요. 무리마다 따로 생각하세요.'
      : p.states === 3
        ? '3단계 판에서는 한 칸을 0·1·2번 중 몇 번 누를지만 정하면 돼요(3번 누르면 제자리). 윗줄부터 남은 밝기만큼 바로 아래 칸을 눌러 맞춰 내려가는 "불 쫓기"가 기본입니다.'
        : '누르는 순서는 상관없고 같은 칸을 두 번 누르면 원래대로예요. 윗줄의 켜진 불은 바로 아래 칸을 눌러 끄며 내려가는 "불 쫓기"를 하고, 마지막 줄에 남는 모양을 보고 첫 줄에서 누를 칸을 정하세요.';
    const used = st.presses.length;
    const left = `지금 판에서는 최소 ${m.total}번 더 누르면 모두 꺼져요.`;
    const over = used + m.total > p.minPresses ? ` (처음부터의 최소는 ${p.minPresses}번이라 이미 ${used}번 누른 지금은 그보다 많아지지만, 끝내기만 하면 정답이에요.)` : '';
    return {
      kind: 'deduction',
      level1: { text: `${r + 1}번째 줄을 보세요. ${left}`, mark: { cells: rowCells(p.size, r) } },
      level2: { text: method + over, mark: { cells: rowCells(p.size, r) } },
      level3: {
        text: times > 1
          ? `${cellName(p.size, i)} 칸을 ${times}번 누르세요(한 번 누를 때마다 한 단계씩). 최소 풀이에 들어 있는 칸이에요.`
          : `${cellName(p.size, i)} 칸을 누르세요. 최소 풀이에 들어 있는 칸이에요.`,
        mark: { cells: [i] },
        apply: { t: 'press', i },
      },
    };
  },
};

export const def: BrainDef = {
  type: 'lights',
  nameKo: '라이트 아웃',
  rulesKo: [
    '칸을 누르면 그 칸과 위·아래·왼쪽·오른쪽 칸의 불이 함께 바뀝니다. 변형 판은 문제 위의 설명을 따르세요.',
    '불을 모두 끄면 완성입니다. 누른 횟수와 최소 횟수를 함께 보여 줘요.',
    '누르는 순서는 결과와 상관없고, 같은 칸을 두 번(3단계 판은 세 번) 누르면 원래대로 돌아옵니다.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
