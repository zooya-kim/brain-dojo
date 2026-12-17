/** 수열·규칙 퍼즐 */

/** 행렬 칸 하나의 속성 */
export interface Cell {
  /** 0 원, 1 사각형, 2 삼각형, 3 마름모, 4 오각형 */
  shape: number;
  /** 도형 개수 1~5 */
  count: number;
  /** 0 빈, 1 빗금, 2 칠함 */
  fill: number;
  /** 0 작게, 1 중간, 2 크게 */
  size: number;
}

export type SeqPuzzle =
  /** 수 수열: null 인 칸 하나를 채운다 (다음 항 또는 가운데 빈칸) */
  | { kind: 'num'; terms: (number | null)[]; hints: [string, string, string]; mark: number[] }
  /**
   * 문자 수열 (마지막 항을 쓴다). 각 항은 글자 하나 또는 글자+수 (예: "ㄷ", "C9").
   * alphabet: ko = ㄱ~ㅎ 14자, en = A~Z
   */
  | { kind: 'sym'; alphabet: 'ko' | 'en'; terms: (string | null)[]; hints: [string, string, string]; mark: number[] }
  /** 3×3 행렬 (마지막 칸이 빈칸) + 보기 */
  | { kind: 'matrix'; cells: (Cell | null)[]; options: Cell[]; hints: [string, string, string]; mark: number[] };

/** 정답: 수/글자 문자열, 행렬은 보기 번호(0부터) 문자열 */
export type SeqSolution = string;
