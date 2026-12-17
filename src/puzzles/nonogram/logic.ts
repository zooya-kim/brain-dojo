/**
 * 노노그램 논리 솔버.
 * 칸 상태는 비트마스크: bit0 = 빈칸 가능, bit k = 색 k 가능. 확정 = 비트 하나.
 * - N1 줄 단위 추론: 한 줄의 단서와 현재 칸만으로 확정되는 칸 전부 (완전 줄 풀이)
 * - N2 가정·모순: 한 칸을 가정하고 줄 추론을 반복해 모순이면 반대로 확정
 */
import type { GradeResult } from '../../core/types';
import type { Clue, NonogramPuzzle } from './types';

export const isSingle = (m: number) => m !== 0 && (m & (m - 1)) === 0;
export const valueOf = (m: number) => 31 - Math.clz32(m); // 단일 비트 → 값 (0 = 빈칸)

/** 한 줄 풀이. 가능한 값만 남긴 새 마스크 배열, 모순이면 null */
export function solveLine(clue: Clue[], cells: ArrayLike<number>): Uint8Array | null {
  const n = cells.length;
  const k = clue.length;
  const canEmpty = (i: number) => (cells[i] & 1) !== 0;
  // cntNot[c][i]: [0,i) 에서 색 c 가 될 수 없는 칸 수
  const colors = new Set(clue.map((b) => b[1]));
  const cntNot = new Map<number, Int32Array>();
  for (const c of colors) {
    const a = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) a[i + 1] = a[i] + ((cells[i] & (1 << c)) ? 0 : 1);
    cntNot.set(c, a);
  }
  const fits = (b: number, s: number) => {
    const [len, c] = clue[b];
    if (s < 0 || s + len > n) return false;
    const a = cntNot.get(c)!;
    return a[s + len] - a[s] === 0;
  };
  const gap = (b: number) => clue[b][1] === clue[b + 1][1]; // b 와 b+1 사이 빈칸 필요?

  const W = n + 2;
  const f = new Uint8Array((k + 1) * W); // f[j*W+i]
  const g = new Uint8Array((k + 1) * W);
  f[0] = 1;
  for (let i = 1; i <= n; i++) f[i] = f[i - 1] && canEmpty(i - 1) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const b = j - 1;
    const len = clue[b][0];
    for (let i = 0; i <= n; i++) {
      let v = i > 0 && f[j * W + i - 1] && canEmpty(i - 1) ? 1 : 0;
      if (!v) {
        const s = i - len;
        if (s >= 0 && fits(b, s)) {
          if (b === 0) v = f[s];
          else if (gap(b - 1)) v = s >= 1 && canEmpty(s - 1) && f[b * W + s - 1] ? 1 : 0;
          else v = f[b * W + s];
        }
      }
      f[j * W + i] = v;
    }
  }
  if (!f[k * W + n]) return null;

  g[k * W + n] = 1;
  for (let i = n - 1; i >= 0; i--) g[k * W + i] = g[k * W + i + 1] && canEmpty(i) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j][0];
    for (let i = n; i >= 0; i--) {
      let v = i < n && canEmpty(i) && g[j * W + i + 1] ? 1 : 0;
      if (!v) {
        const e = i + len;
        if (e <= n && fits(j, i)) {
          if (j === k - 1) v = g[k * W + e];
          else if (gap(j)) v = e < n && canEmpty(e) && g[(j + 1) * W + e + 1] ? 1 : 0;
          else v = g[(j + 1) * W + e];
        }
      }
      g[j * W + i] = v;
    }
  }

  const res = new Uint8Array(n);
  for (let b = 0; b < k; b++) {
    const [len, c] = clue[b];
    for (let s = 0; s + len <= n; s++) {
      if (!fits(b, s)) continue;
      let pre: number;
      if (b === 0) pre = f[s];
      else if (gap(b - 1)) pre = s >= 1 && canEmpty(s - 1) && f[b * W + s - 1] ? 1 : 0;
      else pre = f[b * W + s];
      if (!pre) continue;
      const e = s + len;
      let suf: number;
      if (b === k - 1) suf = g[k * W + e];
      else if (gap(b)) suf = e < n && canEmpty(e) && g[(b + 1) * W + e + 1] ? 1 : 0;
      else suf = g[(b + 1) * W + e];
      if (!suf) continue;
      for (let i = s; i < e; i++) res[i] |= 1 << c;
    }
  }
  for (let i = 0; i < n; i++) {
    if (!canEmpty(i)) continue;
    for (let j = 0; j <= k; j++) {
      if (f[j * W + i] && g[j * W + i + 1]) {
        res[i] |= 1;
        break;
      }
    }
  }
  for (let i = 0; i < n; i++) {
    res[i] &= cells[i];
    if (!res[i]) return null;
  }
  return res;
}

// ── 판 전체 ───────────────────────────────────
export function fullMask(p: NonogramPuzzle): number {
  return (1 << (p.palette.length + 1)) - 1;
}

export function lineCells(p: NonogramPuzzle, line: number): number[] {
  const { width: w, height: h } = p;
  if (line < h) return Array.from({ length: w }, (_, c) => line * w + c);
  const c = line - h;
  return Array.from({ length: h }, (_, r) => r * w + c);
}

export function lineClue(p: NonogramPuzzle, line: number): Clue[] {
  return line < p.height ? p.rows[line] : p.cols[line - p.height];
}

export function lineName(p: NonogramPuzzle, line: number): string {
  return line < p.height ? `${line + 1}행` : `${line - p.height + 1}열`;
}

export interface PropResult {
  ok: boolean;
  /** 모순이 난 줄 */
  failLine?: number;
}

/** 줄 단위 추론을 고정점까지. state 를 직접 바꾼다. */
export function propagate(p: NonogramPuzzle, state: Uint8Array, start?: number[]): PropResult {
  const total = p.width + p.height;
  const queued = new Uint8Array(total);
  const queue: number[] = [];
  const push = (l: number) => {
    if (!queued[l]) {
      queued[l] = 1;
      queue.push(l);
    }
  };
  (start ?? Array.from({ length: total }, (_, i) => i)).forEach(push);
  while (queue.length) {
    const line = queue.shift()!;
    queued[line] = 0;
    const idx = lineCells(p, line);
    const cur = idx.map((i) => state[i]);
    const res = solveLine(lineClue(p, line), cur);
    if (!res) return { ok: false, failLine: line };
    for (let t = 0; t < idx.length; t++) {
      if (res[t] !== cur[t]) {
        state[idx[t]] = res[t];
        const i = idx[t];
        const r = Math.floor(i / p.width), c = i % p.width;
        push(line < p.height ? p.height + c : r);
      }
    }
  }
  return { ok: true };
}

export const isSolved = (s: Uint8Array) => s.every(isSingle);
export const unknownCount = (s: Uint8Array) => s.reduce((n, m) => n + (isSingle(m) ? 0 : 1), 0);

export interface Probe {
  cell: number;
  value: number;
  failLine: number;
}

/** 가정·모순 한 번: 가정하면 모순이 나는 (칸, 값) */
export function findContradiction(p: NonogramPuzzle, state: Uint8Array): Probe | null {
  for (let i = 0; i < state.length; i++) {
    const m = state[i];
    if (isSingle(m)) continue;
    // 칠하는 쪽 가정을 먼저 (사람이 보통 그렇게 함)
    for (let v = 31 - Math.clz32(m); v >= 0; v--) {
      if (!(m & (1 << v))) continue;
      const t = state.slice();
      t[i] = 1 << v;
      const r = Math.floor(i / p.width), c = i % p.width;
      const res = propagate(p, t, [r, p.height + c]);
      if (!res.ok) return { cell: i, value: v, failLine: res.failLine! };
    }
  }
  return null;
}

export interface NonoTrace {
  solved: boolean;
  /** 줄 추론이 처음 멈췄을 때 미정 칸 비율 */
  unknownAfterLine: number;
  contradictions: number;
}

export function logicSolveNonogram(p: NonogramPuzzle, maxContradictions = 400): NonoTrace {
  const state = new Uint8Array(p.width * p.height).fill(fullMask(p));
  let r = propagate(p, state);
  if (!r.ok) return { solved: false, unknownAfterLine: 1, contradictions: 0 };
  const unknownAfterLine = unknownCount(state) / state.length;
  let contradictions = 0;
  while (!isSolved(state)) {
    if (contradictions >= maxContradictions) return { solved: false, unknownAfterLine, contradictions };
    const pr = findContradiction(p, state);
    if (!pr) return { solved: false, unknownAfterLine, contradictions };
    state[pr.cell] &= ~(1 << pr.value);
    contradictions++;
    r = propagate(p, state, [Math.floor(pr.cell / p.width), p.height + (pr.cell % p.width)]);
    if (!r.ok) return { solved: false, unknownAfterLine, contradictions };
  }
  return { solved: true, unknownAfterLine, contradictions };
}

/** 등급 기준 (docs/difficulty.md 와 같은 값) */
export const NONO_RULES = {
  r3MinUnknown: 0.3,
  r3MaxContradictions: 15,
  r3Sizes: [20, 25],
  r4MinContradictionsMono: 8,
  r4MinContradictionsColor: 3,
  r4Sizes: [25, 30],
};

export function gradeNonogram(p: NonogramPuzzle): GradeResult | null {
  const t = logicSolveNonogram(p);
  if (!t.solved) return null; // 깊이 2 이상의 가정이 필요 → 범위 밖
  const size = Math.max(p.width, p.height);
  const color = p.palette.length > 1;
  const R = NONO_RULES;
  const counts = { line: 1, contradiction: t.contradictions };
  if (t.contradictions === 0) {
    if (color) return null; // 컬러는 라운드 4 전용
    if (size === 15) return { tier: 1, hardest: 'line', techniqueCounts: { line: 1 }, score: 1000 + size };
    if (size === 20) return { tier: 2, hardest: 'line', techniqueCounts: { line: 1 }, score: 2000 + size };
    return null;
  }
  const r4Min = color ? R.r4MinContradictionsColor : R.r4MinContradictionsMono;
  if (R.r4Sizes.includes(size) && t.contradictions >= r4Min) {
    return { tier: 4, hardest: 'contradiction-multi', techniqueCounts: counts, score: 4000 + t.contradictions };
  }
  if (!color && R.r3Sizes.includes(size) && t.unknownAfterLine >= R.r3MinUnknown && t.contradictions <= R.r3MaxContradictions) {
    return {
      tier: 3, hardest: 'contradiction-1', techniqueCounts: counts,
      score: 3000 + Math.round(t.unknownAfterLine * 100) + t.contradictions,
    };
  }
  return null; // 어느 라운드 기준에도 맞지 않음
}

/** 해 개수 (limit 까지). 줄 추론 + 분기 */
export function countNonogram(p: NonogramPuzzle, limit: number): number {
  let count = 0;
  const rec = (state: Uint8Array): boolean => {
    if (!propagate(p, state).ok) return false;
    let best = -1;
    for (let i = 0; i < state.length; i++) {
      if (!isSingle(state[i])) {
        best = i;
        break;
      }
    }
    if (best < 0) {
      count++;
      return count >= limit;
    }
    const m = state[best];
    for (let v = 0; v < 8; v++) {
      if (!(m & (1 << v))) continue;
      const t = state.slice();
      t[best] = 1 << v;
      if (rec(t)) return true;
    }
    return false;
  };
  rec(new Uint8Array(p.width * p.height).fill(fullMask(p)));
  return count;
}

/** 해 하나 찾기 (보정용) — 주어진 해와 다른 해가 있으면 돌려준다 */
export function findOtherSolution(p: NonogramPuzzle, known: number[]): number[] | null {
  let found: number[] | null = null;
  const rec = (state: Uint8Array): boolean => {
    if (!propagate(p, state).ok) return false;
    const best = state.findIndex((m) => !isSingle(m));
    if (best < 0) {
      const sol = Array.from(state, valueOf);
      if (sol.some((v, i) => v !== known[i])) {
        found = sol;
        return true;
      }
      return false;
    }
    const m = state[best];
    for (let v = 0; v < 8; v++) {
      if (!(m & (1 << v))) continue;
      const t = state.slice();
      t[best] = 1 << v;
      if (rec(t)) return true;
    }
    return false;
  };
  rec(new Uint8Array(p.width * p.height).fill(fullMask(p)));
  return found;
}
