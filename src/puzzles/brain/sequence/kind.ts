/**
 * 수열·규칙: 수 수열, 글자 수열(ㄱㄴㄷ·ABC + 수), 3×3 행렬 추리.
 * 검증·등급 기준은 analyze.ts 참고. 답은 입력(수·글자) 또는 보기 번호(행렬).
 */
import type { Grader, PuzzleRecord, Validator } from '../../../core/types';
import { answerModel, fixedHints } from '../common/answer';
import type { BrainDef } from '../common/def';
import { analyze, isCorrectSeq } from './analyze';
import type { SeqPuzzle, SeqSolution } from './types';

type Rec = PuzzleRecord<SeqPuzzle, SeqSolution>;

const validator: Validator<SeqPuzzle, SeqSolution> = {
  countSolutions: (p, limit) => Math.min(analyze(p).count, limit),
  isSolution: (p, s) => isCorrectSeq(p, s),
};

const grader: Grader<SeqPuzzle> = {
  grade: (p) => {
    const a = analyze(p);
    if (!a.tier || a.count !== 1) return null;
    return { tier: a.tier, hardest: a.hardest, techniqueCounts: {}, score: a.score };
  },
};

export const def: BrainDef = {
  type: 'sequence',
  nameKo: '수열·규칙',
  rulesKo: [
    '늘어선 수나 글자에서 규칙을 찾아 빈칸(?)에 들어갈 것을 쓰세요.',
    '글자 수열은 글자를 순서 번호(ㄱ=1, ㄴ=2 … / A=1, B=2 …)로 바꿔 보면 규칙이 보여요.',
    '3×3 그림은 가로줄마다 모양·개수·칠·크기가 어떻게 바뀌는지 보고, 빈칸에 맞는 그림을 보기에서 고르세요.',
  ],
  validator,
  grader,
  model: answerModel<SeqPuzzle, SeqSolution>({
    isCorrect: (rec: Rec, v) => isCorrectSeq(rec.puzzle, v),
    solvedValue: (rec: Rec) => rec.solution,
  }),
  hints: fixedHints((rec: Rec) => {
    const p = rec.puzzle;
    const [l1, l2, l3] = p.hints;
    const blank = p.kind === 'matrix' ? 8 : p.terms.indexOf(null);
    return {
      l1,
      l2,
      l3,
      apply: { t: 'answer', value: rec.solution },
      mark1: { cells: p.mark },
      mark2: { cells: p.mark },
      mark3: { cells: [blank] },
    };
  }),
  autoCheck: false,
};
