export interface LightsSpec {
  /** 판 한 변 (3·4·5) */
  size: number;
  /** plus: 자기 + 상하좌우, x: 자기 + 대각선 네 칸 */
  mode: 'plus' | 'x';
  /** 2: 켜짐/꺼짐, 3: 꺼짐 → 약 → 강 → 꺼짐 */
  states: 2 | 3;
}

export interface LightsPuzzle extends LightsSpec {
  /** 칸별 밝기 (행 우선, 0 = 꺼짐) */
  board: number[];
  /** 모두 끄는 데 필요한 최소 누르기 횟수 */
  minPresses: number;
}

/** 최소 풀이 하나: 누를 칸 목록 (3단계 판에서는 같은 칸이 두 번 나올 수 있다) */
export type LightsSolution = number[];

export interface LightsState {
  board: number[];
  /** 지금까지 누른 칸 (순서대로) */
  presses: number[];
}

export type LightsMove = { t: 'press'; i: number };
