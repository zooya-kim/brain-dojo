/** 브릿지(하시) 자료형 */

export interface BridgesPuzzle {
  w: number;
  h: number;
  /** 섬 [행, 열, 다리 수] (행 우선 정렬) */
  islands: [number, number, number][];
}

/** 섬 쌍(geo.pairs 순서)마다 다리 수 0~2 */
export type BridgesSolution = number[];

export interface BridgesState {
  b: number[];
}

export interface BridgesMove {
  t: 'set';
  items: { p: number; v: number }[];
}
