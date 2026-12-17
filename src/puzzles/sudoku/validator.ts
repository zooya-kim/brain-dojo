import type { Validator } from '../../core/types';
import { ALL, bit, boxOf, type Cage, colOf, type Geo, geometryOf, parseGrid, popcount, rowOf, UNITS, type Variant } from './grid';

export interface SudokuPuzzle {
  /** 81자, 빈칸은 '0' */
  grid: string;
  /** 없으면 클래식 */
  variant?: Variant;
  /** 짝홀: 짝수만 들어가는 회색 칸 */
  even?: number[];
  /** 킬러: 케이지 (칸 목록·합) */
  cages?: Cage[];
}
export type SudokuSolution = string;

/** 백트래킹(MRV)으로 해 개수를 limit 까지 센다. 첫 해는 out 에 기록. */
export function countGrid(values: number[], limit: number, out?: number[]): number {
  const v = values.slice();
  const rm = new Array(9).fill(0);
  const cm = new Array(9).fill(0);
  const bm = new Array(9).fill(0);
  for (let c = 0; c < 81; c++) {
    const d = v[c];
    if (!d) continue;
    const b = bit(d);
    if (rm[rowOf(c)] & b || cm[colOf(c)] & b || bm[boxOf(c)] & b) return 0; // 단서끼리 충돌
    rm[rowOf(c)] |= b;
    cm[colOf(c)] |= b;
    bm[boxOf(c)] |= b;
  }
  let count = 0;
  const rec = (): boolean => {
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let c = 0; c < 81; c++) {
      if (v[c]) continue;
      const m = ALL & ~(rm[rowOf(c)] | cm[colOf(c)] | bm[boxOf(c)]);
      const n = popcount(m);
      if (n < bestN) {
        best = c;
        bestMask = m;
        bestN = n;
        if (n <= 1) break;
      }
    }
    if (best < 0) {
      count++;
      if (out && count === 1) for (let i = 0; i < 81; i++) out[i] = v[i];
      return count >= limit;
    }
    if (bestN === 0) return false;
    const r = rowOf(best), cc = colOf(best), b = boxOf(best);
    for (let d = 1; d <= 9; d++) {
      const bb = bit(d);
      if (!(bestMask & bb)) continue;
      v[best] = d;
      rm[r] |= bb;
      cm[cc] |= bb;
      bm[b] |= bb;
      const stop = rec();
      rm[r] &= ~bb;
      cm[cc] &= ~bb;
      bm[b] &= ~bb;
      v[best] = 0;
      if (stop) return true;
    }
    return false;
  };
  rec();
  return count;
}

/** COMBO[k][s] = 서로 다른 숫자 k개로 합 s 를 만드는 집합 마스크 목록 */
export const COMBO: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => [] as number[]));
for (let m = 1; m <= ALL; m++) {
  let s = 0;
  for (let d = 1; d <= 9; d++) if (m & bit(d)) s += d;
  COMBO[popcount(m)][s].push(m);
}

/** 남은 칸 k개, 남은 합 r, 쓸 수 있는 숫자 avail 일 때 케이지 칸에 올 수 있는 숫자 */
export function cageAllowed(k: number, r: number, avail: number): number {
  if (k <= 0 || r < 0 || r > 45) return 0;
  let u = 0;
  for (const m of COMBO[k][r]) if (!(m & ~avail)) u |= m;
  return u;
}

/** 변형 스도쿠(대각선·짝홀·킬러) 해 개수. 클래식은 countGrid 를 쓴다. */
/** budget(탐색 노드 수)을 넘기면 -1 (생성기에서 오래 걸리는 후보를 버릴 때) */
export function countVariant(values: number[], geo: Geo, limit: number, out?: number[], outAll?: number[][], budget = 0): number {
  const v = values.slice();
  const um = new Array(geo.units.length).fill(0);
  const nc = geo.cages.length;
  const cUsed = new Array(nc).fill(0), cSum = new Array(nc).fill(0), cOpen = geo.cages.map((cg) => cg.cells.length);
  for (let c = 0; c < 81; c++) {
    const d = v[c];
    if (!d) continue;
    const b = bit(d);
    if (!(geo.allowed[c] & b)) return 0;
    for (const u of geo.cellUnits[c]) {
      if (um[u] & b) return 0;
      um[u] |= b;
    }
    const k = geo.cageOf[c];
    if (k >= 0) {
      if (cUsed[k] & b) return 0;
      cUsed[k] |= b;
      cSum[k] += d;
      cOpen[k]--;
    }
  }
  for (let k = 0; k < nc; k++) {
    if (cOpen[k] === 0 ? cSum[k] !== geo.cages[k].sum : !cageAllowed(cOpen[k], geo.cages[k].sum - cSum[k], ALL & ~cUsed[k])) return 0;
  }
  let count = 0;
  let nodes = 0;
  let aborted = false;
  const cAllow = new Array(nc).fill(0);
  const masks = new Array(81).fill(0);
  const rec = (): boolean => {
    if (budget && ++nodes > budget) {
      aborted = true;
      return true;
    }
    for (let k = 0; k < nc; k++) cAllow[k] = cOpen[k] ? cageAllowed(cOpen[k], geo.cages[k].sum - cSum[k], ALL & ~cUsed[k]) : 0;
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let c = 0; c < 81; c++) {
      if (v[c]) continue;
      let used = 0;
      for (const u of geo.cellUnits[c]) used |= um[u];
      let m = geo.allowed[c] & ~used;
      const k = geo.cageOf[c];
      if (k >= 0) m &= cAllow[k];
      masks[c] = m;
      const n = popcount(m);
      if (n < bestN) {
        best = c;
        bestMask = m;
        bestN = n;
        if (n === 0) return false;
      }
    }
    if (best >= 0 && bestN > 1) {
      // 단위 안에서 자리가 하나뿐인 숫자(히든 싱글)가 있으면 그 칸·숫자로만 분기, 자리가 없으면 막다른 길
      for (let u = 0; u < geo.units.length && bestN > 1; u++) {
        const need = ALL & ~um[u];
        if (!need) continue;
        let once = 0, twice = 0;
        for (const c of geo.units[u]) {
          if (v[c]) continue;
          twice |= once & masks[c];
          once |= masks[c];
        }
        if (need & ~once) return false;
        const single = need & once & ~twice;
        if (single) {
          const d = single & -single;
          best = geo.units[u].find((c) => !v[c] && masks[c] & d)!;
          bestMask = d;
          bestN = 1;
        }
      }
    }
    if (best < 0) {
      count++;
      if (out && count === 1) for (let i = 0; i < 81; i++) out[i] = v[i];
      if (outAll) outAll.push(v.slice());
      return count >= limit;
    }
    if (bestN === 0) return false;
    const us = geo.cellUnits[best];
    const k = geo.cageOf[best];
    for (let d = 1; d <= 9; d++) {
      const bb = bit(d);
      if (!(bestMask & bb)) continue;
      v[best] = d;
      for (const u of us) um[u] |= bb;
      if (k >= 0) {
        cUsed[k] |= bb;
        cSum[k] += d;
        cOpen[k]--;
      }
      const stop = rec();
      for (const u of us) um[u] &= ~bb;
      if (k >= 0) {
        cUsed[k] &= ~bb;
        cSum[k] -= d;
        cOpen[k]++;
      }
      v[best] = 0;
      if (stop) return true;
    }
    return false;
  };
  rec();
  return aborted ? -1 : count;
}

export function isValidFullGrid(v: number[]): boolean {
  if (v.length !== 81 || v.some((d) => d < 1 || d > 9)) return false;
  return UNITS.every((u) => u.reduce((m, c) => m | bit(v[c]), 0) === ALL);
}

/** 변형 규칙까지 모두 지키는 완성판인가 */
export function isValidVariantGrid(v: number[], geo: Geo): boolean {
  if (v.length !== 81 || v.some((d) => !(d >= 1 && d <= 9))) return false;
  if (!geo.units.every((u) => u.reduce((m, c) => m | bit(v[c]), 0) === ALL)) return false;
  if (!v.every((d, c) => geo.allowed[c] & bit(d))) return false;
  return geo.cages.every((cg) => {
    const m = cg.cells.reduce((x, c) => x | bit(v[c]), 0);
    return popcount(m) === cg.cells.length && cg.cells.reduce((t, c) => t + v[c], 0) === cg.sum;
  });
}

export const sudokuValidator: Validator<SudokuPuzzle, SudokuSolution> = {
  countSolutions: (p, limit) => {
    const geo = geometryOf(p);
    return geo.variant === 'classic' ? countGrid(parseGrid(p.grid), limit) : countVariant(parseGrid(p.grid), geo, limit);
  },
  isSolution: (p, s) => {
    const g = parseGrid(p.grid);
    const sol = parseGrid(s);
    const geo = geometryOf(p);
    const valid = geo.variant === 'classic' ? isValidFullGrid(sol) : isValidVariantGrid(sol, geo);
    return valid && g.every((d, i) => d === 0 || d === sol[i]);
  },
};
