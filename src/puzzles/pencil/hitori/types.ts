/** 히토리 */
export interface HitoriPuzzle {
  /** 한 변 칸 수 */
  n: number;
  /** 칸마다 숫자 1..n, 길이 n*n */
  grid: number[];
}
/** 칸마다 1 = 칠한 칸, 0 = 흰 칸 */
export type HitoriSolution = number[];
/** 칸마다 0 = 빈칸, 1 = 칠함, 2 = 동그라미(흰 칸으로 확정) */
export interface HitoriState {
  cells: number[];
}
export interface HitoriMove {
  t: 'set';
  cells: number[];
  v: 0 | 1 | 2;
}
