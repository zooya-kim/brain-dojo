/**
 * "답을 입력하거나 고르는" 퍼즐의 공통 모델과 고정 힌트.
 * 상태 = 지금 입력한 답 문자열. 채점은 '정답 확인' 때만 (BrainDef.autoCheck = false).
 */
import { normalizeAscii } from '../../../core/fraction';
import type { Hint, HintMark, HintProvider, PlayModel, PuzzleRecord } from '../../../core/types';

export interface AnswerState {
  value: string;
}
export type AnswerMove = { t: 'answer'; value: string };

export function answerModel<P, S>(o: {
  /** 입력한 답이 맞는가 (공백·전각 등은 여기서 정리) */
  isCorrect(rec: PuzzleRecord<P, S>, value: string): boolean;
  /** 포기했을 때 보여 줄 답 */
  solvedValue(rec: PuzzleRecord<P, S>): string;
}): PlayModel<P, S, AnswerState, AnswerMove> {
  return {
    init: () => ({ value: '' }),
    apply: (st, m) => (m.t === 'answer' && m.value !== st.value ? { value: m.value } : st),
    check: (rec, st) => {
      const complete = st.value.trim() !== '';
      return { complete, correct: complete && o.isCorrect(rec, st.value) };
    },
    solved: (rec) => ({ value: o.solvedValue(rec) }),
  };
}

/** 문자 답 비교용 정리: 전각→반각, 공백 제거, 소문자, 끝 문장부호 제거 */
export function normalizeText(s: string): string {
  return normalizeAscii(s)
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[.!?。~]+$/u, '');
}

export interface FixedHintTexts<M = AnswerMove> {
  /** 1단계: 어디를 볼지 */
  l1: string;
  /** 2단계: 어떤 방법(기법)인지 */
  l2: string;
  /** 3단계: 실제 추론 (답에 아주 가깝거나 답 자체) */
  l3: string;
  techniqueId?: string;
  /** 3단계 '적용하기' 버튼이 할 조작 (예: 답 입력) */
  apply?: M;
  mark1?: HintMark;
  mark2?: HintMark;
  mark3?: HintMark;
}

/** 문제마다 정해진(생성기가 써 둔) 3단계 힌트. 상태와 무관 */
export function fixedHints<P, S, St, M>(get: (rec: PuzzleRecord<P, S>, st: St) => FixedHintTexts<M> | null): HintProvider<P, S, St, M> {
  return {
    next(rec, st): Hint<M> | null {
      const h = get(rec, st);
      if (!h) return null;
      return {
        kind: 'deduction',
        level1: { text: h.l1, mark: h.mark1 ?? {} },
        level2: { text: h.l2, techniqueId: h.techniqueId, mark: h.mark2 ?? {} },
        level3: { text: h.l3, mark: h.mark3 ?? {}, apply: h.apply },
      };
    },
  };
}
