/**
 * 켄켄(계산 상자 퍼즐): n×n 라틴 방진. 굵은 선으로 묶인 케이지의 숫자를 적힌 연산으로 계산하면 목표 수가 된다.
 *
 * 라운드 기준 (판 크기는 생성기가 정함: R1 4×4 / R2 5×5 / R3 6×6 / R4 7×7)
 *   등급 = 사람 기법 솔버가 실제로 쓴 가장 높은 단계 (logic.ts 머리말 참고)
 *   R1 = P1만 / R2 = P2 필요 / R3 = P3 필요 / R4 = P4(가정·모순) 필요
 */
import type { CheckResult, Grader, GradeResult, PlayModel, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import { kenkenHints } from './hints';
import {
  basicCandidates, bit, cageOk, colOf, makeCtx, rowOf, searchSolutions, solveHuman, TECH_BY_ID,
} from './logic';
import type { KenkenMove, KenkenPuzzle, KenkenSolution, KenkenState } from './types';

export const SIZE: Record<Round, number> = { 1: 4, 2: 5, 3: 6, 4: 7 };
const OPS = new Set(['+', '-', '*', '/', '=']);

export function wellFormed(p: KenkenPuzzle): boolean {
  if (!p || !Number.isInteger(p.n) || p.n < 3 || p.n > 9 || !Array.isArray(p.cages)) return false;
  const N = p.n * p.n;
  const seen = new Array(N).fill(false);
  for (const cg of p.cages) {
    if (!cg || !Array.isArray(cg.cells) || !cg.cells.length || !OPS.has(cg.op) || !Number.isInteger(cg.target) || cg.target < 1) return false;
    if (cg.op === '=' && cg.cells.length !== 1) return false;
    if (cg.op !== '=' && cg.cells.length < 2) return false;
    if ((cg.op === '-' || cg.op === '/') && cg.cells.length !== 2) return false;
    for (const c of cg.cells) {
      if (!Number.isInteger(c) || c < 0 || c >= N || seen[c]) return false;
      seen[c] = true;
    }
    // 케이지는 상하좌우로 이어져 있어야 한다
    const inCage = new Set(cg.cells);
    const reach = new Set([cg.cells[0]]);
    const stack = [cg.cells[0]];
    while (stack.length) {
      const c = stack.pop()!;
      const r = rowOf(p.n, c), k = colOf(p.n, c);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr, cc = k + dc;
        if (rr < 0 || cc < 0 || rr >= p.n || cc >= p.n) continue;
        const x = rr * p.n + cc;
        if (inCage.has(x) && !reach.has(x)) { reach.add(x); stack.push(x); }
      }
    }
    if (reach.size !== inCage.size) return false;
  }
  return seen.every(Boolean);
}

const validator: Validator<KenkenPuzzle, KenkenSolution> = {
  countSolutions: (p, limit) => {
    if (!wellFormed(p)) return 0;
    const r = searchSolutions(makeCtx(p), limit);
    return r.aborted ? limit : r.sols.length;
  },
  isSolution: (p, s) => {
    if (!wellFormed(p) || typeof s !== 'string' || s.length !== p.n * p.n) return false;
    const v = [...s].map(Number);
    if (v.some((d) => !Number.isInteger(d) || d < 1 || d > p.n)) return false;
    for (let i = 0; i < p.n; i++) {
      const row = new Set<number>(), col = new Set<number>();
      for (let j = 0; j < p.n; j++) { row.add(v[i * p.n + j]); col.add(v[j * p.n + i]); }
      if (row.size !== p.n || col.size !== p.n) return false;
    }
    return p.cages.every((cg) => cageOk(cg.op, cg.target, cg.cells.map((c) => v[c])));
  },
};

const WEIGHT = [0, 1, 4, 10, 30];

const grader: Grader<KenkenPuzzle> = {
  grade: (p): GradeResult | null => {
    if (!wellFormed(p)) return null;
    const r = solveHuman(makeCtx(p));
    if (!r.solved || !r.hardest) return null;
    const tier = Math.max(1, r.level) as Round;
    let score = 0;
    for (const [id, cnt] of Object.entries(r.counts)) score += WEIGHT[TECH_BY_ID[id as keyof typeof TECH_BY_ID].level] * cnt;
    return { tier, hardest: r.hardest, techniqueCounts: r.counts, score };
  },
};

const givenValues = (p: KenkenPuzzle) => {
  const v = new Array(p.n * p.n).fill(0);
  for (const cg of p.cages) if (cg.op === '=') v[cg.cells[0]] = cg.target;
  return v;
};

export const kenkenModel: PlayModel<KenkenPuzzle, KenkenSolution, KenkenState, KenkenMove> = {
  init: (rec) => ({ values: givenValues(rec.puzzle), notes: new Array(rec.puzzle.n * rec.puzzle.n).fill(0) }),
  apply(st, m, rec) {
    const p = rec.puzzle, n = p.n, N = n * n;
    const okCell = (c: unknown): c is number => Number.isInteger(c) && (c as number) >= 0 && (c as number) < N;
    if (!m || typeof m !== 'object') return st;
    const givens = givenValues(p);
    switch (m.t) {
      case 'set': {
        if (!okCell(m.cell) || givens[m.cell] || !Number.isInteger(m.d) || m.d < 0 || m.d > n) return st;
        if (st.values[m.cell] === m.d) return st;
        const values = st.values.slice(), notes = st.notes.slice();
        values[m.cell] = m.d;
        if (m.d) {
          notes[m.cell] = 0;
          const ctx = makeCtx(p);
          for (const q of ctx.peers[m.cell]) notes[q] &= ~bit(m.d);
        }
        return { values, notes };
      }
      case 'note': {
        if (!okCell(m.cell) || st.values[m.cell] || !Number.isInteger(m.d) || m.d < 1 || m.d > n) return st;
        const notes = st.notes.slice();
        notes[m.cell] ^= bit(m.d);
        return { ...st, notes };
      }
      case 'setNotes': {
        if (!okCell(m.cell) || st.values[m.cell] || st.notes[m.cell] === m.mask) return st;
        const notes = st.notes.slice();
        notes[m.cell] = m.mask & makeCtx(p).full;
        return { ...st, notes };
      }
      case 'eliminate': {
        if (!Array.isArray(m.items)) return st;
        const basic = basicCandidates(makeCtx(p), st.values);
        const notes = st.notes.slice();
        let changed = false;
        for (const { cell, digit } of m.items) {
          if (!okCell(cell) || st.values[cell]) continue;
          const before = notes[cell];
          if (!notes[cell]) notes[cell] = basic[cell];
          notes[cell] &= ~bit(digit);
          if (notes[cell] !== before) changed = true;
        }
        return changed ? { ...st, notes } : st;
      }
      default:
        return st;
    }
  },
  check(rec, st): CheckResult {
    const complete = st.values.every((v) => v > 0);
    return { complete, correct: complete && st.values.join('') === rec.solution };
  },
  solved: (rec) => ({ values: [...rec.solution].map(Number), notes: new Array(rec.puzzle.n * rec.puzzle.n).fill(0) }),
};

/** 같은 행·열에 같은 숫자가 있는 칸 (규칙 위반 표시용) */
export function conflicts(n: number, values: number[]): Set<number> {
  const out = new Set<number>();
  for (let a = 0; a < values.length; a++) {
    if (!values[a]) continue;
    for (let b = a + 1; b < values.length; b++) {
      if (values[b] !== values[a]) continue;
      if (rowOf(n, a) === rowOf(n, b) || colOf(n, a) === colOf(n, b)) { out.add(a); out.add(b); }
    }
  }
  return out;
}

export const def: BrainDef = {
  type: 'kenken',
  nameKo: '켄켄',
  rulesKo: [
    '각 행과 각 열에 1부터 판 크기(n)까지의 숫자가 한 번씩 들어갑니다.',
    '굵은 선으로 묶인 칸(케이지)의 숫자를 왼쪽 위에 적힌 연산(+ − × ÷)으로 계산하면 적힌 수가 됩니다. −와 ÷는 두 칸 케이지에만 있고, 큰 수에서 작은 수를 빼거나 나눕니다.',
    '한 칸짜리 케이지는 처음부터 숫자가 들어가 있어요. 케이지 안에서도 같은 행·열이 아니면 같은 숫자가 다시 나올 수 있어요.',
    '칸을 누르고 아래 숫자판으로 입력합니다. 메모 모드로 후보를 적을 수 있어요. 키보드: 방향키 이동, 숫자 입력, Shift+숫자 또는 N 키로 메모, 0·Backspace 지우기, Ctrl+Z 되돌리기.',
  ],
  validator,
  grader,
  model: kenkenModel,
  hints: kenkenHints,
  autoCheck: true,
};
