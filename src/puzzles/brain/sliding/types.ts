export interface SlidingPuzzle {
  /** 3 = 8퍼즐, 4 = 15퍼즐 */
  size: number;
  /** 행 우선 배치, 0 = 빈칸 */
  tiles: number[];
  /** 최소 이동 수 (타일 하나를 한 칸 옮기면 1) */
  optimal: number;
}

/** 최적 풀이 하나: 옮길 타일 번호 순서 */
export type SlidingSolution = number[];

export interface SlidingState {
  tiles: number[];
  /** 지금까지 옮긴 타일 수 */
  moves: number;
}

/** cell: 누른 칸 (빈칸과 같은 줄이면 사이 타일이 함께 밀린다) */
export type SlidingMove = { t: 'tap'; cell: number };
