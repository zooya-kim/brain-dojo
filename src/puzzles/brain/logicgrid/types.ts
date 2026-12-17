/**
 * 논리 그리드: N명 × K항목(첫 항목 = 사람 이름). 항목마다 값이 사람마다 하나씩, 겹치지 않게 정해진다.
 * 단서는 구조(Clue)로만 저장하고 문장은 cats.ts 의 clueText 로 만든다.
 */

/** 한 항목 (cats[0] 은 사람: id 'person', values = 이름) */
export interface LGCat {
  /** cats.ts 의 항목 정의 id (문장 틀) */
  id: string;
  values: string[];
}

/** 대상 하나: [항목 번호, 값 번호]. 항목 0 이면 그 사람 자신 */
export type Ent = [number, number];

export type Clue =
  /** a 와 b 는 같은 사람 */
  | { k: 'is'; a: Ent; b: Ent }
  /** a 와 b 는 다른 사람 */
  | { k: 'not'; a: Ent; b: Ent }
  /** a 는 b 이거나 c (둘 중 정확히 하나) */
  | { k: 'or'; a: Ent; b: Ent; c: Ent }
  /** 순서 항목 o 에서 a 의 값이 b 보다 크다 */
  | { k: 'more'; a: Ent; b: Ent; o: number }
  /** 순서 항목 o 에서 a 와 b 는 바로 이웃 (차이 1) */
  | { k: 'adj'; a: Ent; b: Ent; o: number }
  /** 순서 항목 o 에서 a 의 값 = b 의 값 + d */
  | { k: 'gap'; a: Ent; b: Ent; o: number; d: number };

export interface LogicGridPuzzle {
  intro: string;
  cats: LGCat[];
  clues: Clue[];
}

/** sol[i][c-1] = i번 사람의 항목 c 값 번호 (c ≥ 1) */
export type LogicGridSolution = number[][];

/** 표 상태: cells[i*(K-1) + (c-1)] = 값 번호, 비었으면 -1. struck = 다 쓴 단서 번호 */
export interface LogicGridState {
  cells: number[];
  struck: number[];
}
export type LogicGridMove = { t: 'set'; cell: number; v: number } | { t: 'strike'; k: number };
