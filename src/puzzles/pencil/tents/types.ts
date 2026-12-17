/** 텐트 자료형 */

export interface TnPuzzle {
  /** 판 크기 n×n */
  n: number;
  /** 나무가 있는 칸 (행 우선 r*n+c, 오름차순) */
  trees: number[];
  /** 행마다 텐트 수 */
  rows: number[];
  /** 열마다 텐트 수 */
  cols: number[];
}

/** 정답: 길이 n*n, '1' = 텐트 */
export type TnSolution = string;

/** 0 = 빈칸(미정), 1 = 텐트, 2 = 풀밭(텐트 없음 표시). 나무 칸은 늘 0 */
export interface TnState {
  cells: number[];
}

export type TnMove =
  /** 탭: 빈칸 → 텐트 → 풀밭 → 빈칸 */
  | { t: 'tap'; i: number }
  /** 여러 칸을 한 값으로 (드래그 풀밭 칠하기, 힌트 적용) */
  | { t: 'set'; items: { i: number; v: number }[] };
