/**
 * 참말·거짓말: 사람마다 한 마디씩 한다. 참말쟁이는 늘 참, 거짓말쟁이는 늘 거짓을 말한다.
 * 진술은 구조(Stmt)로만 저장하고, 문장은 logic.ts 의 stmtText 로 만든다.
 */

/** 사람 번호는 0..n-1 */
export type Stmt =
  /** p는 참말쟁이(honest=true)/거짓말쟁이예요 */
  | { k: 'is'; p: number; honest: boolean }
  /** a와 b는 같은 편이에요 */
  | { k: 'same'; a: number; b: number }
  /** a와 b는 서로 다른 편이에요 */
  | { k: 'diff'; a: number; b: number }
  /** a와 b 중 정확히 한 명만 참말쟁이예요 (diff 와 같은 뜻의 다른 표현) */
  | { k: 'one'; a: number; b: number }
  /** a와 b는 둘 다 참말쟁이/거짓말쟁이예요 */
  | { k: 'both'; a: number; b: number; honest: boolean }
  /** a와 b 중 적어도 한 명은 참말쟁이/거짓말쟁이예요 */
  | { k: 'some'; a: number; b: number; honest: boolean }
  /** 우리 중 거짓말쟁이는 정확히/적어도/많아야 n명이에요 */
  | { k: 'count'; op: 'eq' | 'ge' | 'le'; n: number }
  /** c 라면 t 예요 (c 가 참인데 t 가 거짓일 때만 거짓) */
  | { k: 'if'; c: Stmt; t: Stmt };

export interface LiarsPuzzle {
  /** 등장인물 이름 (사람 번호 순) */
  names: string[];
  /** 세는 단위: 사람 '명', 동물 '마리' */
  unit: '명' | '마리';
  /** 도입 문장 (상황 설명) */
  intro: string;
  /** stmts[i] = i번 사람이 한 말 */
  stmts: Stmt[];
  /** 거짓말쟁이 수를 미리 알려 주면 그 수, 아니면 null */
  liars: number | null;
}

/** true = 참말쟁이 */
export type LiarsSolution = boolean[];

/** 판 상태: 사람마다 0 모름 / 1 참말쟁이 / 2 거짓말쟁이 */
export interface LiarsState {
  marks: number[];
}
export type LiarsMove = { t: 'mark'; i: number; v: number };
