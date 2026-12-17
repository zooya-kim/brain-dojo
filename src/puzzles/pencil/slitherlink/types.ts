/** 슬리더링크 자료형 */

export interface SlitherPuzzle {
  w: number;
  h: number;
  /** 칸 단서 (행 우선, 길이 w*h). '.' = 단서 없음, '0'~'3' */
  clues: string;
}

/** 변마다 '1'(선) / '0'(빈 변). 변 번호는 geo.ts 참고 */
export type SlitherSolution = string;

/** 변 상태: 0 = 빈 변, 1 = 선, 2 = × (보조 표시) */
export type EdgeMark = 0 | 1 | 2;

export interface SlitherState {
  e: EdgeMark[];
}

export interface SlitherMove {
  t: 'set';
  items: { e: number; v: EdgeMark }[];
}
