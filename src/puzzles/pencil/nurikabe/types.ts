/** 누리카베 */
export interface NuriPuzzle {
  w: number;
  h: number;
  /** 칸마다 숫자 (0 = 숫자 없음), 길이 w*h */
  clues: number[];
}
/** 칸마다 1 = 칠한 칸(바다), 0 = 섬 */
export type NuriSolution = number[];
/** 칸마다 0 = 빈칸, 1 = 칠함(바다), 2 = 점(섬으로 확정). 숫자 칸은 항상 0 */
export interface NuriState {
  cells: number[];
}
export interface NuriMove {
  t: 'set';
  cells: number[];
  v: 0 | 1 | 2;
}
