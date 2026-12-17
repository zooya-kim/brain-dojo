export interface RiverEntity {
  name: string;
  /** 배를 저을 수 있는가 (다리형: 손전등을 들 수 있는가) */
  rower: boolean;
  /** 몸무게 kg (무게 제한이 있을 때) */
  weight?: number;
  /** 건너는 데 걸리는 분 (다리형) */
  time?: number;
}

/** a 와 b 가 같은 곳(강가·배 위)에 있는데 guards 중 아무도 없으면 안 된다 */
export interface Conflict {
  a: number;
  b: number;
  guards: number[];
}

/** weak 무리가 있는 곳에서 strong 무리 수가 weak 수보다 많으면 안 된다 */
export interface Outnumber {
  weak: number[];
  strong: number[];
  weakName: string;
  strongName: string;
}

export interface RiverPuzzle {
  /** boat: 이동 횟수 제한, bridge: 손전등 하나 + 걸린 시간 제한 */
  kind: 'boat' | 'bridge';
  title: string;
  /** 탈것 이름 (배·뗏목·보트). 없으면 배 */
  vessel?: string;
  /** 문제 설명 (\n 문단, **굵게**) */
  story: string;
  entities: RiverEntity[];
  /** 한 번에 건널 수 있는 수 */
  capacity: number;
  maxWeight?: number;
  conflicts?: Conflict[];
  outnumber?: Outnumber;
  /** boat: 최대 이동 횟수, bridge: 최대 분 — 둘 다 진짜 최솟값 */
  limit: number;
}

/** 최적 풀이: 건너는 무리 목록 (첫 번째는 왼쪽 → 오른쪽, 이후 번갈아) */
export type RiverSolution = number[][];

export interface RiverState {
  /** 비트 i = 1 이면 오른쪽(건너편) */
  right: number;
  /** 배(손전등) 위치 0 = 왼쪽, 1 = 오른쪽 */
  side: 0 | 1;
  /** 배에 태운(고른) 것들 */
  load: number[];
  /** 지금까지 건넌 무리 */
  log: number[][];
  /** 이동 횟수 또는 걸린 분 */
  cost: number;
}

export type RiverMove =
  | { t: 'load'; e: number }
  | { t: 'cross'; who?: number[] }
  | { t: 'rewind'; to: number };
