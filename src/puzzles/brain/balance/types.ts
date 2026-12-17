export interface BalancePuzzle {
  /** 의심 동전 수 (번호 1..n, 내부 index 0..n−1) */
  n: number;
  /** 진짜로 알려진 기준 동전 수 (index n..n+refs−1) */
  refs: number;
  /** 가짜 무게: 무거움 / 가벼움 / 모름 */
  fake: 'heavy' | 'light' | 'unknown';
  /** 가짜 개수. 2 = 두 개 모두 같은 만큼 무거움 */
  fakes: 1 | 2;
  /** 무거운지 가벼운지도 맞혀야 하나 (fake = unknown 일 때만 의미) */
  needDirection: boolean;
  /** 저울 사용 제한 = 최소 횟수 */
  weighings: number;
}

/** L = 왼쪽이 무거움(내려감), R = 오른쪽이 무거움, E = 평형 */
export type Outcome = 'L' | 'E' | 'R';

export interface Pans {
  left: number[];
  right: number[];
}

export interface Weighing extends Pans {
  result: Outcome;
}

export interface BalanceAnswer {
  coins: number[];
  dir?: 'heavy' | 'light';
}

/** 최적 풀이: 심술궂은 저울(결정적)을 상대로 한 저울질 순서와 최종 답 */
export interface BalanceSolution {
  plan: Pans[];
  answer: BalanceAnswer;
}

export interface BalanceState {
  /** 동전별 위치: 0 내려놓음, 1 왼쪽 접시, 2 오른쪽 접시 (기준 동전 포함) */
  pans: number[];
  history: Weighing[];
  /** 가짜로 고른 동전 */
  pick: number[];
  dir: 'heavy' | 'light' | null;
}

export type BalanceMove =
  | { t: 'cycle'; i: number }
  | { t: 'clear' }
  | { t: 'weigh' }
  | { t: 'weighSet'; left: number[]; right: number[] }
  | { t: 'pick'; i: number }
  | { t: 'dir'; d: 'heavy' | 'light' }
  | { t: 'answer'; coins: number[]; dir?: 'heavy' | 'light' }
  | { t: 'rewind'; to: number };
