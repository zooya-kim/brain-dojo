/**
 * 퍼즐 종류별 검증기·등급 판정기 목록 (React 없음 → Node 스크립트·테스트·브라우저 공용).
 * 새 퍼즐 종류를 추가하면 여기에 등록한다.
 */
import type { Category, Grader, Validator } from '../core/types';
import { nonogramGrader, nonogramValidator } from './nonogram/validator';
import { sudokuGrader } from './sudoku/logic/solver';
import { sudokuValidator } from './sudoku/validator';

export interface CatalogEntry {
  type: string;
  category: Category;
  nameKo: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  validator: Validator<any, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  grader: Grader<any> | null;
}

export const CATALOG: CatalogEntry[] = [
  { type: 'sudoku', category: 'sudoku', nameKo: '스도쿠', validator: sudokuValidator, grader: sudokuGrader },
  // 스도쿠 변형(대각선·짝홀·킬러): 같은 검증기·등급 판정기가 문제의 variant 를 보고 규칙을 더한다
  { type: 'sudokuv', category: 'sudoku', nameKo: '스도쿠 변형', validator: sudokuValidator, grader: sudokuGrader },
  { type: 'nonogram', category: 'nonogram', nameKo: '노노그램', validator: nonogramValidator, grader: nonogramGrader },
];

export const catalogByType = (t: string) => CATALOG.find((c) => c.type === t);
