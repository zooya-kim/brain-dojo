/** 스타 배틀 자료형 */

export interface SbPuzzle {
  /** 판 크기 n×n (영역도 n개) */
  n: number;
  /** 행·열·영역마다 놓을 별 수 */
  k: number;
  /** 칸(행 우선 r*n+c) → 영역 번호 0..n-1 */
  regions: number[];
}

/** 정답: 길이 n*n, '1' = 별, '0' = 빈칸 */
export type SbSolution = string;

/** 0 = 빈칸(미정), 1 = 별, 2 = 점(별 없음 표시) */
export interface SbState {
  cells: number[];
}

export type SbMove =
  /** 탭: 빈칸 → 별 → 점 → 빈칸 */
  | { t: 'tap'; i: number }
  /** 여러 칸을 한 값으로 (드래그 점 칠하기, 힌트 적용) */
  | { t: 'set'; items: { i: number; v: number }[] };
