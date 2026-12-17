import type { Frac } from '../../../core/fraction';
import type { Rng } from '../../../core/rng';
import type { Round } from '../../../core/types';

/** 템플릿 매개변수 (수만. 문장 꾸밈은 text 에만 들어간다) */
export type Params = Record<string, number>;

/** 그림 (경로 문제 등) */
export type Figure = { kind: 'grid'; w: number; h: number; via?: [number, number]; block?: [number, number] };

export interface ProbPuzzle {
  /** 템플릿 ID (등급·정답을 다시 계산하는 열쇠) */
  tid: string;
  params: Params;
  /** 문제 글 (\n 문단, **굵게**) */
  text: string;
  /** 'int' 정수(경우의 수) / 'frac' 분수·소수 */
  form: 'int' | 'frac';
  unit?: string;
  hints: [string, string, string];
  figure?: Figure;
}

/** 대표 정답 (예: "13/27", "48") */
export type ProbSolution = string;

/** 전수 계산 결과: value 가 정답. fav/tot 는 힌트·해설용 */
export interface Calc {
  value: Frac;
  fav?: number;
  tot?: number;
  /** 템플릿마다 해설에 쓰는 보조 값 */
  aux?: Record<string, number>;
}

export interface Rendered {
  text: string;
  hints: [string, string, string];
  explanation: string;
  figure?: Figure;
}

export interface Template {
  id: string;
  tier: Round;
  form: 'int' | 'frac';
  unit?: string;
  /** 매개변수 뽑기 (생성기 전용). 쓸모없는 조합이면 null */
  sample(rng: Rng): Params | null;
  /** 표본공간을 모두 나열해 정확한 답을 구한다. 매개변수가 범위 밖이면 null */
  compute(p: Params): Calc | null;
  /** 문제 글·힌트·해설 (생성기에서 한 번 만들어 저장) */
  render(p: Params, c: Calc, rng: Rng): Rendered;
}
