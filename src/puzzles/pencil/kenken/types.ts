/** 켄켄(계산 상자 퍼즐) 자료형 */

/** '=' 는 1칸 케이지(주어진 숫자) */
export type KenkenOp = '+' | '-' | '*' | '/' | '=';

export interface KenkenCage {
  /** 칸 번호 (행 우선, r*n+c) */
  cells: number[];
  op: KenkenOp;
  target: number;
}

export interface KenkenPuzzle {
  n: number;
  cages: KenkenCage[];
}

/** 정답: n*n 자리 숫자 문자열 (행 우선) */
export type KenkenSolution = string;

export interface KenkenState {
  values: number[];
  /** 메모 비트마스크 (bit d = 1<<d) */
  notes: number[];
}

export type KenkenMove =
  | { t: 'set'; cell: number; d: number }
  | { t: 'note'; cell: number; d: number }
  | { t: 'setNotes'; cell: number; mask: number }
  | { t: 'eliminate'; items: { cell: number; digit: number }[] };
