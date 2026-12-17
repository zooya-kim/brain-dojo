/**
 * 확률·수학: 템플릿(templates.ts) + 매개변수로 만든 문제. 퍼즐 JSON 의 tid·params 로
 * 정답을 전수 계산해 다시 구하므로, 등급과 정답 모두 퍼즐 JSON 만으로 결정된다.
 * 입력은 parseFrac 으로 읽어 값이 같으면 정답 (3/6 = 1/2 = 0.5 = 50%).
 */
import { eq, type Frac, parseFrac } from '../../../core/fraction';
import type { Grader, PuzzleRecord, Validator } from '../../../core/types';
import { answerModel, fixedHints } from '../common/answer';
import type { BrainDef } from '../common/def';
import { TEMPLATES, templateOf } from './templates';
import type { ProbPuzzle, ProbSolution } from './types';

type Rec = PuzzleRecord<ProbPuzzle, ProbSolution>;

/** 정답 값 (템플릿으로 다시 계산) */
export function answerOf(p: ProbPuzzle): Frac | null {
  const t = templateOf(p.tid);
  if (!t) return null;
  try {
    return t.compute(p.params)?.value ?? null;
  } catch {
    return null;
  }
}

/** 입력 읽기: 끝의 단위(가지, 원, 개 …)·공백은 무시 */
export function readAnswer(s: string): Frac | null {
  return parseFrac(s.replace(/[가-힣\s]+$/u, '').replace(/^\s*(약|정답|답)\s*[:：]?\s*/u, ''));
}

export function isCorrect(p: ProbPuzzle, s: string): boolean {
  const a = answerOf(p);
  const v = readAnswer(s);
  return !!a && !!v && eq(a, v);
}

const validator: Validator<ProbPuzzle, ProbSolution> = {
  // 답은 수 하나이므로, 템플릿이 정답을 정확히 계산해 내고 형식(정수 문제는 정수)이 맞으면 해가 하나
  countSolutions: (p) => {
    const t = templateOf(p.tid);
    const a = answerOf(p);
    if (!t || !a || t.form !== p.form) return 0;
    if (p.form === 'int' && a.d !== 1) return 0;
    return 1;
  },
  isSolution: (p, s) => isCorrect(p, s),
};

const grader: Grader<ProbPuzzle> = {
  grade: (p) => {
    const t = templateOf(p.tid);
    const a = answerOf(p);
    if (!t || !a) return null;
    const idx = TEMPLATES.filter((x) => x.tier === t.tier).indexOf(t);
    // 같은 라운드 안: 템플릿 순서 + 답(분모)의 크기
    const score = idx * 10 + Math.min(9, String(a.d).length * 2 + (a.n < 0 ? 1 : 0));
    return { tier: t.tier, hardest: t.id, techniqueCounts: {}, score };
  },
};

export const def: BrainDef = {
  type: 'probability',
  nameKo: '확률·수학',
  rulesKo: [
    '문제를 읽고 경우의 수나 확률, 기댓값을 구해 입력하세요.',
    '확률은 분수(예: 3/8)로 쓰면 돼요. 약분하지 않아도 되고, 나누어떨어지면 소수(0.375)나 백분율(37.5%)도 받아요.',
    '주사위·동전·카드·공은 따로 말이 없으면 모든 결과가 같은 확률로 나온다고 생각하세요.',
  ],
  validator,
  grader,
  model: answerModel<ProbPuzzle, ProbSolution>({
    isCorrect: (rec: Rec, v) => isCorrect(rec.puzzle, v),
    solvedValue: (rec: Rec) => rec.solution,
  }),
  hints: fixedHints((rec: Rec) => {
    const [l1, l2, l3] = rec.puzzle.hints;
    return { l1, l2, l3, apply: { t: 'answer', value: rec.solution } };
  }),
  autoCheck: false,
};
