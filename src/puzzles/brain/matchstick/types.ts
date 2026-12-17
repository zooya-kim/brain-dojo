/**
 * 성냥개비 퍼즐.
 *
 * 등식(eq): 칸 배치가 고정된 일곱 막대 숫자 + 연산 칸. 개비 위치는 칸 순서대로 번호를 매긴다.
 *   숫자 칸 7자리: a(위) b(오른쪽 위) c(오른쪽 아래) d(아래) e(왼쪽 아래) f(왼쪽 위) g(가운데)
 *   연산 칸 3자리: 0 가로(위쪽) 1 가로(아래쪽) 2 세로 → '−' = {0}, '+' = {0,2}, '=' = {0,1}
 * 도형(shape): w×h 격자의 변. 가로 변 (h+1)·w 개 다음에 세로 변 h·(w+1) 개.
 */

/** 등식: layout = 세 수의 자릿수 (예: [1,1,2] → □ ○ □ ○ □□) */
export interface EqPuzzle {
  kind: 'eq';
  layout: number[];
  /** 처음 놓인 개비 위치 (오름차순) */
  sticks: number[];
  /** 옮겨야 하는 개비 수 */
  k: number;
}

/** 'same-size': 모든 정사각형의 크기가 같다. 'no-share': 정사각형끼리 개비를 함께 쓰지 않는다. */
export type ShapeCond = 'same-size' | 'no-share';

export interface ShapePuzzle {
  kind: 'shape';
  w: number;
  h: number;
  sticks: number[];
  k: number;
  /** 만들어야 할 정사각형 수 (모든 크기 포함) */
  target: number;
  cond?: ShapeCond;
}

export type MatchPuzzle = EqPuzzle | ShapePuzzle;
/** 정답 = 옮긴 뒤 개비 위치 (오름차순) */
export type MatchSolution = number[];

export interface MatchState {
  /** 판 위에 놓인 개비 (오름차순) */
  placed: number[];
  /** 집어 든 개비가 원래 있던 자리 */
  held: number | null;
}

export type MatchMove =
  | { t: 'pick'; pos: number }
  | { t: 'drop'; pos: number }
  /** 판 전체를 이 배치로 (처음으로 / 힌트 적용) */
  | { t: 'set'; sticks: number[] };
