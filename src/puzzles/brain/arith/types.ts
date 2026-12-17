/** 숫자 연산(24 게임 등): 주어진 수를 한 번씩 써서 목표 값을 만든다. */
export interface ArithPuzzle {
  /** 주어진 수 (1~13, 오름차순) */
  nums: number[];
  target: number;
}

/** 대표 정답 식 (예: "(8 - 2) × (1 + 3)") */
export type ArithSolution = string;
