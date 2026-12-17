/** 카쿠로 자료형 */

/** 흰칸 = 0, 검은 칸 = [아래 방향 합, 오른쪽 방향 합] (0 = 단서 없음) */
export type KakuroCell = 0 | [number, number];

export interface KakuroPuzzle {
  w: number;
  h: number;
  /** 행 우선 w*h 칸. 첫 행·첫 열은 항상 검은 칸 */
  cells: KakuroCell[];
}

/** 정답: w*h 자리 문자열, 검은 칸은 '0' */
export type KakuroSolution = string;

export interface KakuroState {
  values: number[];
  /** 메모 비트마스크 (bit d = 1<<d) */
  notes: number[];
}

export type KakuroMove =
  | { t: 'set'; cell: number; d: number }
  | { t: 'note'; cell: number; d: number }
  | { t: 'setNotes'; cell: number; mask: number }
  | { t: 'eliminate'; items: { cell: number; digit: number }[] };
