/**
 * 숫자 연산 (24 게임 등). 주어진 수를 한 번씩, + − × ÷ 와 괄호로 써서 목표 값을 만든다.
 * 플레이어가 입력한 식은 정확한 분수 파서(logic.ts)로 계산해 채점한다.
 * 등급 기준은 grade.ts 참고.
 */
import type { Grader, PuzzleRecord, Validator } from '../../../core/types';
import { answerModel, fixedHints } from '../common/answer';
import type { BrainDef } from '../common/def';
import { analyze, gradeArith } from './grade';
import { isCorrectExpr } from './logic';
import { arithHints } from './text';
import type { ArithPuzzle, ArithSolution } from './types';

type Rec = PuzzleRecord<ArithPuzzle, ArithSolution>;

const validator: Validator<ArithPuzzle, ArithSolution> = {
  // 맞는 식이면 무엇이든 정답으로 받으므로 "답"은 하나(= 목표 값을 만드는 것)다.
  // 따라서 해가 하나 이상 있으면 1 을 돌려준다. 서로 다른 해의 개수는 등급(grade)에만 쓴다.
  countSolutions: (p) => (analyze(p).solutions.length > 0 ? 1 : 0),
  isSolution: (p, s) => isCorrectExpr(s, p.nums, p.target),
};

const grader: Grader<ArithPuzzle> = { grade: gradeArith };

export const def: BrainDef = {
  type: 'arith',
  nameKo: '숫자 연산',
  rulesKo: [
    '주어진 수를 모두 정확히 한 번씩 써서 목표 값을 만드는 식을 쓰세요.',
    '+ − × ÷ 와 괄호를 쓸 수 있어요. 숫자를 이어 붙이거나(1과 2로 12), 괄호 앞뒤에서 ×를 생략할 수는 없어요.',
    '중간 계산이 분수가 되어도 괜찮아요. 아래 단추로 수와 기호를 넣을 수 있고, *, /, x 로 입력해도 돼요.',
  ],
  validator,
  grader,
  model: answerModel<ArithPuzzle, ArithSolution>({
    isCorrect: (rec: Rec, v) => isCorrectExpr(v, rec.puzzle.nums, rec.puzzle.target),
    solvedValue: (rec: Rec) => rec.solution,
  }),
  hints: fixedHints((rec: Rec) => arithHints(rec.puzzle)),
  autoCheck: false,
};
