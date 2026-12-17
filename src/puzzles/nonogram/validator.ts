import type { Grader, Validator } from '../../core/types';
import { countNonogram, gradeNonogram } from './logic';
import { cluesFromImage, type NonogramPuzzle, type NonogramSolution, parseSolution } from './types';

export const nonogramValidator: Validator<NonogramPuzzle, NonogramSolution> = {
  countSolutions: (p, limit) => countNonogram(p, limit),
  isSolution: (p, s) => {
    if (s.length !== p.width * p.height) return false;
    const { rows, cols } = cluesFromImage(parseSolution(s), p.width, p.height);
    return JSON.stringify(rows) === JSON.stringify(p.rows) && JSON.stringify(cols) === JSON.stringify(p.cols);
  },
};

export const nonogramGrader: Grader<NonogramPuzzle> = { grade: gradeNonogram };
