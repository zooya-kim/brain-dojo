/** 라이트 아웃 생성: 꺼진 판에서 무작위로 눌러 만든 뒤, GF(p)로 최소 누르기를 다시 계산해 라운드 범위에 맞는 것만 남긴다. */
import type { Maker, Round } from '../../../core/types';
import { def, RANGES } from './kind';
import { cellName, countsToPresses, minSolve, press } from './logic';
import type { LightsPuzzle, LightsSpec } from './types';

function specFor(round: Round, pick: number): LightsSpec {
  if (round === 1) return { size: 3, mode: 'plus', states: 2 };
  if (round === 2) return { size: 4, mode: 'plus', states: 2 };
  if (round === 3) return { size: 5, mode: 'plus', states: 2 };
  // R4 변형: 3단계 밝기 / 대각선 / 대각선 + 3단계
  return [
    { size: 5, mode: 'plus', states: 3 },
    { size: 5, mode: 'x', states: 2 },
    { size: 5, mode: 'x', states: 3 },
  ][pick % 3] as LightsSpec;
}

export const make: Maker = (round, rng, existing) => {
  const spec = specFor(round, existing.length + rng.int(2));
  const N = spec.size * spec.size;
  const [lo, hi] = RANGES[round];
  const want = lo + rng.int(hi - lo + 3); // 무작위로 누른 수 (최소는 이보다 작아질 수 있다)
  let board = new Array(N).fill(0);
  for (let k = 0; k < want; k++) board = press(spec, board, rng.int(N));
  if (board.every((v) => v === 0)) return null;
  const m = minSolve(spec, board);
  if (!m || m.total < lo || m.total > hi) return null;
  const puzzle: LightsPuzzle = { ...spec, board, minPresses: m.total };
  const grade = def.grader.grade(puzzle);
  if (!grade || grade.tier !== round) return null;
  const solution = countsToPresses(m.counts);
  const cells = m.counts
    .map((c, i) => (c ? `${cellName(spec.size, i)}${c > 1 ? `(${c}번)` : ''}` : ''))
    .filter(Boolean);
  const unique = m.ties === 1 ? '이 조합이 유일한 최소 풀이예요.' : `같은 횟수의 최소 풀이가 ${m.ties}가지 있어요.`;
  const explanation =
    `최소 ${m.total}번: ${cells.join(', ')} 칸을 누르면 모두 꺼집니다. ` +
    `누르는 순서는 상관없고, ${unique}`;
  return {
    puzzle,
    solution,
    grade,
    explanation,
    meta: { source: 'generated', note: `${spec.size}x${spec.size} ${spec.mode} ${spec.states}단계 min=${m.total}` },
  };
};
