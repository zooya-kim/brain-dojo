/**
 * 퍼즐 공통 인터페이스.
 * - generator 는 Node(scripts/)에서만 import 한다 (브라우저 번들 제외).
 * - validator / grader / model / hints 는 Node·브라우저 공용 순수 TS.
 * - Renderer 는 브라우저 전용 (src/puzzles/<type>/view).
 */
import type { Rng } from './rng';

export type Round = 1 | 2 | 3 | 4;
export const ROUNDS: Round[] = [1, 2, 3, 4];
export type Category = 'sudoku' | 'nonogram' | 'pencil' | 'brain';

export interface GradeResult {
  tier: Round;
  /** 꼭 필요했던 가장 어려운 기법 ID */
  hardest: string;
  techniqueCounts: Record<string, number>;
  /** 같은 라운드 안에서의 세부 난이도 (클수록 어려움) */
  score: number;
}

export interface PuzzleRecord<P = unknown, S = unknown> {
  id: string;
  type: string;
  round: Round;
  puzzle: P;
  solution: S;
  grade: GradeResult;
  explanation?: string;
  accept?: string[];
  authoredHints?: [string, string, string];
  meta?: { title?: string; source: 'generated' | 'authored'; seed?: number; note?: string };
}

export interface Generator<P, S> {
  generate(round: Round, rng: Rng): { puzzle: P; solution: S; meta?: PuzzleRecord['meta'] } | null;
}

/** 생성 스크립트가 받는 한 문제 (id·type·round 는 스크립트가 붙인다) */
export type Made = Omit<PuzzleRecord, 'id' | 'type' | 'round'>;
/** 문제 하나를 만들어 본다. 조건에 안 맞으면 null (스크립트가 다시 시도). existing = 이미 풀에 있는 문제 */
export type Maker = (round: Round, rng: Rng, existing: PuzzleRecord[]) => Made | null;

export interface Validator<P, S> {
  /** 해 개수를 limit 까지만 센다. 유일성 = countSolutions(p, 2) === 1 */
  countSolutions(puzzle: P, limit: number): number;
  isSolution(puzzle: P, candidate: S): boolean;
}

export interface Grader<P> {
  /** 사람 기법만 쓰는 논리 솔버로 등급을 매긴다. 기법 범위를 벗어나면 null. */
  grade(puzzle: P): GradeResult | null;
}

export interface CheckResult {
  complete: boolean;
  correct: boolean;
}

export interface PlayModel<P, S, State, Move> {
  init(rec: PuzzleRecord<P, S>): State;
  apply(state: State, move: Move, rec: PuzzleRecord<P, S>): State;
  check(rec: PuzzleRecord<P, S>, state: State): CheckResult;
  /** 포기 시 정답을 보여 주는 상태 */
  solved(rec: PuzzleRecord<P, S>): State;
}

/** 힌트가 가리키는 영역 (퍼즐마다 해석) */
export interface HintMark {
  cells?: number[];
  /** 줄/상자 등 영역 이름 */
  units?: string[];
  /** 후보 소거/확정 표시 (스도쿠) */
  eliminate?: { cell: number; digit: number }[];
  place?: { cell: number; value: number }[];
  /** 강조할 기법 패턴 칸 */
  pattern?: number[];
}

export interface Hint<Move = unknown> {
  kind: 'mistake' | 'deduction';
  level1: { text: string; mark: HintMark };
  level2: { text: string; techniqueId?: string; mark: HintMark };
  level3: { text: string; mark: HintMark; apply?: Move };
}

export interface HintProvider<P, S, State, Move> {
  next(rec: PuzzleRecord<P, S>, state: State): Hint<Move> | null;
}
