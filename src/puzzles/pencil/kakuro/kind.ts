/**
 * 카쿠로: 흰칸에 1~9를 넣는다. 검은 칸의 단서는 오른쪽(가로)·아래(세로)로 이어진 흰칸들의 합이고, 한 줄 안에서 숫자는 겹치지 않는다.
 *
 * 라운드 기준 (판 크기는 단서 칸 포함, 생성기가 정함: R1 6×6 / R2 8×8 / R3 10×10 / R4 10×12(가로×세로))
 *   등급 = 사람 기법 솔버가 실제로 쓴 가장 높은 단계 (logic.ts 머리말 참고)
 *   R1 = P1만 / R2 = P2 필요 / R3 = P3 필요 / R4 = P4(가정·모순) 필요
 */
import type { CheckResult, Grader, GradeResult, PlayModel, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import { kakuroHints } from './hints';
import { basicCandidates, bit, combosFor, FULL, makeCtx, searchSolutions, solveHuman, TECH_BY_ID } from './logic';
import type { KakuroMove, KakuroPuzzle, KakuroSolution, KakuroState } from './types';

/** [가로, 세로] (단서 칸 포함) */
export const SIZE: Record<Round, [number, number]> = { 1: [6, 6], 2: [8, 8], 3: [10, 10], 4: [10, 12] };

export function wellFormed(p: KakuroPuzzle): boolean {
  if (!p || !Number.isInteger(p.w) || !Number.isInteger(p.h) || p.w < 3 || p.h < 3 || p.w > 16 || p.h > 16) return false;
  if (!Array.isArray(p.cells) || p.cells.length !== p.w * p.h) return false;
  for (let c = 0; c < p.cells.length; c++) {
    const x = p.cells[c];
    if (x === 0) {
      if (c < p.w || c % p.w === 0) return false; // 첫 행·첫 열은 검은 칸
      continue;
    }
    if (!Array.isArray(x) || x.length !== 2 || !x.every((v) => Number.isInteger(v) && v >= 0 && v <= 45)) return false;
  }
  const ctx = makeCtx(p);
  if (!ctx.whites.length) return false;
  for (const run of ctx.runs) {
    if (run.cells.length < 2 || run.cells.length > 9 || !combosFor(run.cells.length, run.sum).length) return false;
  }
  return ctx.whites.every((c) => ctx.runOf[c][0] >= 0 && ctx.runOf[c][1] >= 0);
}

const validator: Validator<KakuroPuzzle, KakuroSolution> = {
  countSolutions: (p, limit) => {
    if (!wellFormed(p)) return 0;
    const r = searchSolutions(makeCtx(p), limit);
    return r.aborted ? limit : r.sols.length;
  },
  isSolution: (p, s) => {
    if (!wellFormed(p) || typeof s !== 'string' || s.length !== p.w * p.h) return false;
    const ctx = makeCtx(p);
    const v = [...s].map(Number);
    for (let c = 0; c < ctx.N; c++) {
      if (ctx.white[c] ? !(v[c] >= 1 && v[c] <= 9) : v[c] !== 0) return false;
    }
    return ctx.runs.every((run) => {
      const ds = run.cells.map((c) => v[c]);
      return new Set(ds).size === ds.length && ds.reduce((a, b) => a + b, 0) === run.sum;
    });
  },
};

const WEIGHT = [0, 1, 3, 8, 25];

const grader: Grader<KakuroPuzzle> = {
  grade: (p): GradeResult | null => {
    if (!wellFormed(p)) return null;
    const r = solveHuman(makeCtx(p));
    if (!r.solved || !r.hardest) return null;
    let score = 0;
    for (const [id, cnt] of Object.entries(r.counts)) score += WEIGHT[TECH_BY_ID[id as keyof typeof TECH_BY_ID].level] * cnt;
    return { tier: Math.max(1, r.level) as Round, hardest: r.hardest, techniqueCounts: r.counts, score };
  },
};

export const kakuroModel: PlayModel<KakuroPuzzle, KakuroSolution, KakuroState, KakuroMove> = {
  init: (rec) => ({ values: new Array(rec.puzzle.w * rec.puzzle.h).fill(0), notes: new Array(rec.puzzle.w * rec.puzzle.h).fill(0) }),
  apply(st, m, rec) {
    const p = rec.puzzle;
    if (!m || typeof m !== 'object') return st;
    const ctx = makeCtx(p);
    const okCell = (c: unknown): c is number => Number.isInteger(c) && (c as number) >= 0 && (c as number) < ctx.N && ctx.white[c as number];
    switch (m.t) {
      case 'set': {
        if (!okCell(m.cell) || !Number.isInteger(m.d) || m.d < 0 || m.d > 9 || st.values[m.cell] === m.d) return st;
        const values = st.values.slice(), notes = st.notes.slice();
        values[m.cell] = m.d;
        if (m.d) {
          notes[m.cell] = 0;
          for (const q of ctx.peers[m.cell]) notes[q] &= ~bit(m.d);
        }
        return { values, notes };
      }
      case 'note': {
        if (!okCell(m.cell) || st.values[m.cell] || !Number.isInteger(m.d) || m.d < 1 || m.d > 9) return st;
        const notes = st.notes.slice();
        notes[m.cell] ^= bit(m.d);
        return { ...st, notes };
      }
      case 'setNotes': {
        if (!okCell(m.cell) || st.values[m.cell] || st.notes[m.cell] === (m.mask & FULL)) return st;
        const notes = st.notes.slice();
        notes[m.cell] = m.mask & FULL;
        return { ...st, notes };
      }
      case 'eliminate': {
        if (!Array.isArray(m.items)) return st;
        const basic = basicCandidates(ctx, st.values);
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
    const ctx = makeCtx(rec.puzzle);
    const complete = ctx.whites.every((c) => st.values[c] > 0);
    return { complete, correct: complete && ctx.whites.every((c) => st.values[c] === Number(rec.solution[c])) };
  },
  solved: (rec) => ({ values: [...rec.solution].map(Number), notes: new Array(rec.puzzle.w * rec.puzzle.h).fill(0) }),
};

/** 같은 줄에 같은 숫자가 있는 칸 (규칙 위반 표시용) */
export function conflicts(p: KakuroPuzzle, values: number[]): Set<number> {
  const ctx = makeCtx(p);
  const out = new Set<number>();
  for (const run of ctx.runs) {
    for (let i = 0; i < run.cells.length; i++) {
      for (let j = i + 1; j < run.cells.length; j++) {
        const a = run.cells[i], b = run.cells[j];
        if (values[a] && values[a] === values[b]) { out.add(a); out.add(b); }
      }
    }
  }
  return out;
}

export const def: BrainDef = {
  type: 'kakuro',
  nameKo: '카쿠로',
  rulesKo: [
    '흰칸마다 1~9 중 하나를 넣습니다.',
    '검은 칸의 대각선 위 숫자는 오른쪽으로 이어진 흰칸들의 합, 아래 숫자는 아래로 이어진 흰칸들의 합입니다.',
    '합을 이루는 한 줄 안에서는 같은 숫자를 두 번 쓸 수 없어요. (예: 2칸 합 3은 1+2, 2칸 합 17은 8+9뿐)',
    '흰칸을 누르고 아래 숫자판으로 입력합니다. 메모 모드로 후보를 적을 수 있고, 선택한 칸의 가로·세로 줄에 가능한 조합이 아래에 보여요. 키보드: 방향키 이동, 숫자 입력, Shift+숫자 또는 N 키로 메모, 0·Backspace 지우기, Ctrl+Z 되돌리기.',
  ],
  validator,
  grader,
  model: kakuroModel,
  hints: kakuroHints,
  autoCheck: true,
};
