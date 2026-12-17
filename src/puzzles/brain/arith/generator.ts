/** 숫자 연산 문제 생성 (Node 전용). 수를 뽑고 grade.ts 기준으로 라운드에 맞는 것만 남긴다. */
import type { Maker } from '../../../core/types';
import { analyze } from './grade';
import { targetStats } from './logic';
import { explainText } from './text';
import type { ArithPuzzle } from './types';

const MULTISETS: number[][] = [];
for (let a = 1; a <= 13; a++) for (let b = a; b <= 13; b++) for (let c = b; c <= 13; c++) for (let d = c; d <= 13; d++) MULTISETS.push([a, b, c, d]);

export const make: Maker = (round, rng, existing) => {
  const used = new Set(existing.map((r) => (r.puzzle as ArithPuzzle).nums.join(',')));
  let p: ArithPuzzle;
  if (round === 4) {
    const nums = Array.from({ length: 5 }, () => 1 + rng.int(13)).sort((a, b) => a - b);
    if (used.has(nums.join(','))) return null;
    const ok = targetStats(nums, 10, 100).filter((t) => t.target !== 24 && !t.anyEasy && t.count <= 3);
    if (!ok.length) return null;
    p = { nums, target: rng.pick(ok).target };
  } else {
    // 중복 있는 조합(5,5,5,1 등)도 같은 확률로 나오도록 '수 묶음' 목록에서 고른다
    const nums = [...rng.pick(MULTISETS)];
    if (used.has(nums.join(','))) return null;
    p = { nums, target: 24 };
  }
  const a = analyze(p);
  if (a.tier !== round) return null;
  return {
    puzzle: p,
    solution: a.solutions[0].expr,
    grade: { tier: round, hardest: a.hardest, techniqueCounts: { solutions: a.solutions.length }, score: a.score },
    meta: { source: 'generated', note: `해 ${a.solutions.length}개` },
    explanation: explainText(p),
  };
};
