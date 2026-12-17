/**
 * 켄켄 논리: 케이지 조합 열거, 전수 탐색(해 개수), 사람 기법 솔버.
 *
 * 사람 기법 (쉬운 것부터 시도, 등급 = 실제로 필요했던 가장 높은 단계)
 *   P1 기본  kenken-full-house   마지막 칸 (행·열에 빈칸 하나)
 *            kenken-cage-last    케이지 마지막 칸 (계산으로 바로 나옴)
 *            kenken-naked-single 후보 하나
 *            kenken-hidden-single 숨은 싱글 (행·열에서 그 숫자가 갈 곳이 하나)
 *            kenken-cage-combo   케이지 조합 (케이지 계산만으로 가능한 숫자 제한)
 *   P2 중급  kenken-cage-cross   케이지 조합 교차 (조합 목록 × 행·열 후보)
 *            kenken-cage-line    케이지 필수 숫자 (어느 조합이든 한 줄에 들어가는 숫자를 그 줄 다른 칸에서 지움)
 *   P3 고급  kenken-naked-pair / kenken-naked-triple  행·열 안 네이키드 페어·트리플 (케이지 사이 짝)
 *            kenken-line-sum     행·열 합 규칙 (한 줄 합 = n(n+1)/2, 안쪽·바깥쪽 칸 계산)
 *   P4 가정  kenken-assume       한 칸에 후보 하나를 넣어 보고 P1~P3로 따라가 모순이면 지움 (깊이 1)
 */
import { josa, josaD } from '../../../core/korean';
import type { KenkenCage, KenkenOp, KenkenPuzzle } from './types';

export const bit = (d: number) => 1 << d;
export function popcount(m: number): number {
  let c = 0;
  while (m) { m &= m - 1; c++; }
  return c;
}
export function digitsOf(m: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d);
  return out;
}
export const lowest = (m: number) => {
  for (let d = 1; d <= 9; d++) if (m & bit(d)) return d;
  return 0;
};
export const fullMask = (n: number) => (1 << (n + 1)) - 2;

export const OP_SYMBOL: Record<KenkenOp, string> = { '+': '+', '-': '−', '*': '×', '/': '÷', '=': '' };
export const cageLabel = (c: KenkenCage) => (c.op === '=' ? String(c.target) : `${c.target}${OP_SYMBOL[c.op]}`);

export const rowOf = (n: number, c: number) => Math.floor(c / n);
export const colOf = (n: number, c: number) => c % n;
export const cellName = (n: number, c: number) => `${rowOf(n, c) + 1}행 ${colOf(n, c) + 1}열`;
export const cellList = (n: number, cells: number[]) => cells.map((c) => cellName(n, c)).join(', ');
export const digitList = (ds: number[]) => ds.join('·');

export function cageOk(op: KenkenOp, target: number, vals: number[]): boolean {
  switch (op) {
    case '=': return vals.length === 1 && vals[0] === target;
    case '+': return vals.reduce((a, b) => a + b, 0) === target;
    case '*': return vals.reduce((a, b) => a * b, 1) === target;
    case '-': return vals.length === 2 && Math.abs(vals[0] - vals[1]) === target;
    case '/': {
      if (vals.length !== 2) return false;
      const hi = Math.max(vals[0], vals[1]), lo = Math.min(vals[0], vals[1]);
      return hi === lo * target;
    }
  }
}

export interface Line { name: string; cells: number[] }

export interface Ctx {
  p: KenkenPuzzle;
  n: number;
  N: number;
  full: number;
  cageOf: number[];
  /** 케이지마다 (행·열 중복 없이) 계산이 맞는 숫자 배치 전체 */
  tuples: number[][][];
  /** 0..n-1 행, n..2n-1 열 */
  lines: Line[];
  peers: number[][];
}

function enumTuples(n: number, cage: KenkenCage): number[][] {
  const cells = cage.cells, k = cells.length, out: number[][] = [];
  const cur: number[] = [];
  const clash = (i: number, d: number) => {
    for (let j = 0; j < i; j++) {
      if (cur[j] !== d) continue;
      if (rowOf(n, cells[j]) === rowOf(n, cells[i]) || colOf(n, cells[j]) === colOf(n, cells[i])) return true;
    }
    return false;
  };
  const rec = (i: number, acc: number) => {
    if (i === k) {
      if (cageOk(cage.op, cage.target, cur)) out.push(cur.slice());
      return;
    }
    for (let d = 1; d <= n; d++) {
      if (clash(i, d)) continue;
      if (cage.op === '+' && acc + d + (k - i - 1) > cage.target) continue;
      if (cage.op === '*' && cage.target % (acc * d) !== 0) continue;
      cur[i] = d;
      rec(i + 1, cage.op === '+' ? acc + d : cage.op === '*' ? acc * d : 0);
    }
  };
  rec(0, cage.op === '*' ? 1 : 0);
  return out;
}

const CTX_CACHE = new WeakMap<KenkenPuzzle, Ctx>();

export function makeCtx(p: KenkenPuzzle): Ctx {
  const hit = CTX_CACHE.get(p);
  if (hit) return hit;
  const n = p.n, N = n * n;
  const cageOf = new Array(N).fill(-1);
  p.cages.forEach((cg, k) => cg.cells.forEach((c) => (cageOf[c] = k)));
  const lines: Line[] = [];
  for (let r = 0; r < n; r++) lines.push({ name: `${r + 1}행`, cells: Array.from({ length: n }, (_, c) => r * n + c) });
  for (let c = 0; c < n; c++) lines.push({ name: `${c + 1}열`, cells: Array.from({ length: n }, (_, r) => r * n + c) });
  const peers: number[][] = [];
  for (let c = 0; c < N; c++) {
    const ps: number[] = [];
    for (let x = 0; x < N; x++) if (x !== c && (rowOf(n, x) === rowOf(n, c) || colOf(n, x) === colOf(n, c))) ps.push(x);
    peers.push(ps);
  }
  const ctx: Ctx = { p, n, N, full: fullMask(n), cageOf, tuples: p.cages.map((cg) => enumTuples(n, cg)), lines, peers };
  CTX_CACHE.set(p, ctx);
  return ctx;
}

// ── 풀이 상태 ─────────────────────────────────────
export interface SState {
  values: number[];
  /** 후보 비트마스크. 들어간 칸은 bit(값) */
  cand: number[];
}

export function place(ctx: Ctx, st: SState, cell: number, d: number): SState {
  const values = st.values.slice(), cand = st.cand.slice();
  values[cell] = d;
  cand[cell] = bit(d);
  for (const q of ctx.peers[cell]) if (!values[q]) cand[q] &= ~bit(d);
  return { values, cand };
}

export function eliminate(st: SState, items: { cell: number; digit: number }[]): SState {
  const cand = st.cand.slice();
  for (const { cell, digit } of items) if (!st.values[cell]) cand[cell] &= ~bit(digit);
  return { values: st.values, cand };
}

/** 주어진 칸(1칸 케이지)만 넣은 처음 상태 */
export function initialState(ctx: Ctx): SState {
  let st: SState = { values: new Array(ctx.N).fill(0), cand: new Array(ctx.N).fill(ctx.full) };
  ctx.p.cages.forEach((cg) => {
    if (cg.op === '=') st = place(ctx, st, cg.cells[0], cg.target);
  });
  return st;
}

/** 들어간 숫자 기준 행·열 후보 (메모가 없을 때 기본값) */
export function basicCandidates(ctx: Ctx, values: number[]): number[] {
  return values.map((v, c) => {
    if (v) return bit(v);
    let m = ctx.full;
    for (const q of ctx.peers[c]) if (values[q]) m &= ~bit(values[q]);
    return m;
  });
}

export const consistent = (ctx: Ctx, st: SState, k: number) =>
  ctx.tuples[k].filter((t) => t.every((d, i) => st.cand[ctx.p.cages[k].cells[i]] & bit(d)));

const matchPlaced = (ctx: Ctx, st: SState, k: number) =>
  ctx.tuples[k].filter((t) => t.every((d, i) => { const v = st.values[ctx.p.cages[k].cells[i]]; return !v || v === d; }));

/** 서로 다른 숫자 묶음(정렬)으로 줄인 조합 목록 */
export function combosOf(tuples: number[][]): number[][] {
  const seen = new Map<string, number[]>();
  for (const t of tuples) {
    const s = t.slice().sort((a, b) => a - b);
    seen.set(s.join(','), s);
  }
  return [...seen.values()].sort((a, b) => a.join(',').localeCompare(b.join(',')));
}

export const isSolved = (st: SState) => st.values.every((v) => v > 0);

/** 모순이면 이유(한국어), 아니면 null */
export function broken(ctx: Ctx, st: SState): string | null {
  const { n } = ctx;
  for (let c = 0; c < ctx.N; c++) if (!st.values[c] && !st.cand[c]) return `${cellName(n, c)}에 들어갈 숫자가 없어져요`;
  for (const L of ctx.lines) {
    let seen = 0;
    for (const c of L.cells) {
      const v = st.values[c];
      if (!v) continue;
      if (seen & bit(v)) return `${L.name}에 ${josaD(v, '이', '가')} 두 번 들어가요`;
      seen |= bit(v);
    }
    for (let d = 1; d <= n; d++) {
      if (!L.cells.some((c) => st.cand[c] & bit(d))) return `${L.name}에 ${josaD(d, '이', '가')} 들어갈 자리가 없어져요`;
    }
  }
  for (let k = 0; k < ctx.p.cages.length; k++) {
    if (!consistent(ctx, st, k).length) return `‘${cageLabel(ctx.p.cages[k])}’ 케이지를 맞출 수 없어요`;
  }
  return null;
}

// ── 사람 기법 ─────────────────────────────────────
export type KenkenTech =
  | 'kenken-full-house' | 'kenken-cage-last' | 'kenken-naked-single' | 'kenken-hidden-single' | 'kenken-cage-combo'
  | 'kenken-cage-cross' | 'kenken-cage-line'
  | 'kenken-naked-pair' | 'kenken-naked-triple' | 'kenken-line-sum'
  | 'kenken-assume';

export interface LineSumInfo {
  band: string;
  total: number;
  mode: 'innie' | 'outie';
  /** 계산에 쓴 케이지와 그 합 */
  cages: { k: number; sum: number }[];
  /** 이미 들어간 칸들의 합 (빼거나 더하는 값) */
  placedSum: number;
  /** 결과 칸 (1칸이면 값 확정, 2칸이면 합 제한) */
  targets: number[];
  value: number;
}

export interface Step {
  tech: KenkenTech;
  place?: { cell: number; digit: number };
  elim?: { cell: number; digit: number }[];
  /** 근거 칸 */
  pattern: number[];
  /** 살펴볼 줄 이름 */
  units: string[];
  cage?: number;
  digits?: number[];
  /** 조합 설명용: 원래 조합 / 남은 조합 */
  combos?: number[][];
  kept?: number[][];
  sum?: LineSumInfo;
  /** 가정·모순 */
  assume?: { cell: number; digit: number; reason: string; steps: number };
}

type TechFn = (ctx: Ctx, st: SState) => Step | null;

const fullHouse: TechFn = (ctx, st) => {
  for (const L of ctx.lines) {
    const empty = L.cells.filter((c) => !st.values[c]);
    if (empty.length !== 1) continue;
    let used = 0;
    for (const c of L.cells) if (st.values[c]) used |= bit(st.values[c]);
    const miss = ctx.full & ~used;
    if (popcount(miss) !== 1) continue;
    const d = lowest(miss), c = empty[0];
    if (!(st.cand[c] & bit(d))) continue;
    return { tech: 'kenken-full-house', place: { cell: c, digit: d }, pattern: [c], units: [L.name], digits: [d] };
  }
  return null;
};

const cageLast: TechFn = (ctx, st) => {
  for (let k = 0; k < ctx.p.cages.length; k++) {
    const cells = ctx.p.cages[k].cells;
    if (cells.length < 2) continue;
    const empty = cells.map((c, i) => (st.values[c] ? -1 : i)).filter((i) => i >= 0);
    if (empty.length !== 1) continue;
    const poss = new Set(matchPlaced(ctx, st, k).map((t) => t[empty[0]]));
    if (poss.size !== 1) continue;
    const d = [...poss][0], c = cells[empty[0]];
    if (!(st.cand[c] & bit(d))) continue;
    return { tech: 'kenken-cage-last', place: { cell: c, digit: d }, pattern: cells.slice(), units: [], cage: k, digits: [d] };
  }
  return null;
};

const nakedSingle: TechFn = (ctx, st) => {
  for (let c = 0; c < ctx.N; c++) {
    if (st.values[c] || popcount(st.cand[c]) !== 1) continue;
    const d = lowest(st.cand[c]);
    return { tech: 'kenken-naked-single', place: { cell: c, digit: d }, pattern: [c], units: [], digits: [d] };
  }
  return null;
};

const hiddenSingle: TechFn = (ctx, st) => {
  for (const L of ctx.lines) {
    for (let d = 1; d <= ctx.n; d++) {
      if (L.cells.some((c) => st.values[c] === d)) continue;
      const where = L.cells.filter((c) => !st.values[c] && st.cand[c] & bit(d));
      if (where.length !== 1) continue;
      return { tech: 'kenken-hidden-single', place: { cell: where[0], digit: d }, pattern: [where[0]], units: [L.name], digits: [d] };
    }
  }
  return null;
};

/** 튜플 목록으로 케이지 칸 후보를 좁힐 때 지워지는 것 */
function cageElims(ctx: Ctx, st: SState, k: number, T: number[][]) {
  const cells = ctx.p.cages[k].cells;
  const elim: { cell: number; digit: number }[] = [];
  cells.forEach((c, i) => {
    if (st.values[c]) return;
    let allowed = 0;
    for (const t of T) allowed |= bit(t[i]);
    for (const d of digitsOf(st.cand[c] & ~allowed)) elim.push({ cell: c, digit: d });
  });
  return elim;
}

/** 덜 복잡한(조합이 적은) 케이지부터 */
function cageOrder(ctx: Ctx): number[] {
  return ctx.p.cages.map((_, k) => k).sort((a, b) => ctx.tuples[a].length - ctx.tuples[b].length || a - b);
}

const cageCombo: TechFn = (ctx, st) => {
  for (const k of cageOrder(ctx)) {
    const cg = ctx.p.cages[k];
    if (cg.cells.length < 2 || cg.cells.every((c) => st.values[c])) continue;
    const T = matchPlaced(ctx, st, k);
    const elim = cageElims(ctx, st, k, T);
    if (!elim.length) continue;
    return { tech: 'kenken-cage-combo', elim, pattern: cg.cells.slice(), units: [], cage: k, combos: combosOf(T) };
  }
  return null;
};

const cageCross: TechFn = (ctx, st) => {
  for (const k of cageOrder(ctx)) {
    const cg = ctx.p.cages[k];
    if (cg.cells.length < 2 || cg.cells.every((c) => st.values[c])) continue;
    const T = consistent(ctx, st, k);
    if (!T.length) continue;
    const elim = cageElims(ctx, st, k, T);
    if (!elim.length) continue;
    return { tech: 'kenken-cage-cross', elim, pattern: cg.cells.slice(), units: [], cage: k, combos: combosOf(matchPlaced(ctx, st, k)), kept: combosOf(T) };
  }
  return null;
};

const cageLine: TechFn = (ctx, st) => {
  for (const k of cageOrder(ctx)) {
    const cg = ctx.p.cages[k];
    if (cg.cells.length < 2) continue;
    const T = consistent(ctx, st, k);
    if (!T.length) continue;
    const inCage = new Set(cg.cells);
    for (const L of ctx.lines) {
      const inL = new Set(L.cells);
      const mine = cg.cells.filter((c) => inL.has(c));
      if (!mine.length) continue;
      for (let d = 1; d <= ctx.n; d++) {
        if (!T.every((t) => t.some((v, i) => v === d && inL.has(cg.cells[i])))) continue;
        const elim = L.cells.filter((c) => !inCage.has(c) && !st.values[c] && st.cand[c] & bit(d)).map((c) => ({ cell: c, digit: d }));
        if (!elim.length) continue;
        return { tech: 'kenken-cage-line', elim, pattern: mine, units: [L.name], cage: k, digits: [d], kept: combosOf(T) };
      }
    }
  }
  return null;
};

function nakedSubset(size: 2 | 3): TechFn {
  return (ctx, st) => {
    for (const L of ctx.lines) {
      const open = L.cells.filter((c) => !st.values[c] && popcount(st.cand[c]) <= size);
      const pick = (from: number, chosen: number[], mask: number): Step | null => {
        if (chosen.length === size) {
          if (popcount(mask) !== size) return null;
          const elim: { cell: number; digit: number }[] = [];
          for (const c of L.cells) {
            if (st.values[c] || chosen.includes(c)) continue;
            for (const d of digitsOf(st.cand[c] & mask)) elim.push({ cell: c, digit: d });
          }
          if (!elim.length) return null;
          return {
            tech: size === 2 ? 'kenken-naked-pair' : 'kenken-naked-triple',
            elim, pattern: chosen.slice(), units: [L.name], digits: digitsOf(mask),
          };
        }
        for (let i = from; i < open.length; i++) {
          const m = mask | st.cand[open[i]];
          if (popcount(m) > size) continue;
          const r = pick(i + 1, [...chosen, open[i]], m);
          if (r) return r;
        }
        return null;
      };
      const r = pick(0, [], 0);
      if (r) return r;
    }
    return null;
  };
}

/** 두 칸의 합이 S일 때 짝이 없는 후보를 지운다 */
function pairSumElims(ctx: Ctx, st: SState, a: number, b: number, S: number) {
  const peer = ctx.peers[a].includes(b);
  const elim: { cell: number; digit: number }[] = [];
  for (const [x, y] of [[a, b], [b, a]]) {
    for (const d of digitsOf(st.cand[x])) {
      const e = S - d;
      const ok = e >= 1 && e <= ctx.n && st.cand[y] & bit(e) && !(peer && e === d);
      if (!ok) elim.push({ cell: x, digit: d });
    }
  }
  return elim;
}

const lineSum: TechFn = (ctx, st) => {
  const { n, p } = ctx;
  const fixed: (number | null)[] = p.cages.map((_, k) => {
    const T = consistent(ctx, st, k);
    if (!T.length) return null;
    const s0 = T[0].reduce((a, b) => a + b, 0);
    return T.every((t) => t.reduce((a, b) => a + b, 0) === s0) ? s0 : null;
  });
  const lineTotal = (n * (n + 1)) / 2;
  for (const orient of ['row', 'col'] as const) {
    for (let len = 1; len < n; len++) {
      for (let start = 0; start + len <= n; start++) {
        const inBand = (c: number) => {
          const x = orient === 'row' ? rowOf(n, c) : colOf(n, c);
          return x >= start && x < start + len;
        };
        const band = orient === 'row'
          ? (len === 1 ? `${start + 1}행` : `${start + 1}~${start + len}행`)
          : (len === 1 ? `${start + 1}열` : `${start + 1}~${start + len}열`);
        const total = len * lineTotal;
        const cells: number[] = [];
        for (let c = 0; c < ctx.N; c++) if (inBand(c)) cells.push(c);
        const touching = [...new Set(cells.map((c) => ctx.cageOf[c]))];
        const inside = touching.filter((k) => fixed[k] !== null && p.cages[k].cells.every(inBand) && p.cages[k].cells.length > 1);
        const covered = new Set(inside.flatMap((k) => p.cages[k].cells));
        const known = inside.reduce((a, k) => a + (fixed[k] as number), 0);
        const rest = cells.filter((c) => !covered.has(c));
        const restPlaced = rest.filter((c) => st.values[c]);
        const placedSum = restPlaced.reduce((a, c) => a + st.values[c], 0);
        const unknown = rest.filter((c) => !st.values[c]);
        const cagesInfo = inside.map((k) => ({ k, sum: fixed[k] as number }));
        // 안쪽 칸(innie)
        if (inside.length && (unknown.length === 1 || unknown.length === 2)) {
          const S = total - known - placedSum;
          const info: LineSumInfo = { band, total, mode: 'innie', cages: cagesInfo, placedSum, targets: unknown, value: S };
          if (unknown.length === 1) {
            const c = unknown[0];
            if (S >= 1 && S <= n && st.cand[c] & bit(S)) {
              return { tech: 'kenken-line-sum', place: { cell: c, digit: S }, pattern: unknown, units: [band], sum: info };
            }
          } else {
            const elim = pairSumElims(ctx, st, unknown[0], unknown[1], S);
            if (elim.length) return { tech: 'kenken-line-sum', elim, pattern: unknown, units: [band], sum: info };
          }
        }
        // 바깥쪽 칸(outie): 남은 칸을 모두 덮는, 합이 정해진 걸친 케이지
        if (!unknown.length) continue;
        const partial = [...new Set(unknown.map((c) => ctx.cageOf[c]))];
        if (partial.some((k) => fixed[k] === null || p.cages[k].cells.every(inBand))) continue;
        const pCells = partial.flatMap((k) => p.cages[k].cells);
        const inP = new Set(pCells);
        const restNotP = rest.filter((c) => !inP.has(c)).reduce((a, c) => a + st.values[c], 0); // 모두 들어간 칸
        const sumRestInP = total - known - restNotP;
        const outside = pCells.filter((c) => !inBand(c));
        const outPlaced = outside.filter((c) => st.values[c]).reduce((a, c) => a + st.values[c], 0);
        const outUnknown = outside.filter((c) => !st.values[c]);
        const cageSum = partial.reduce((a, k) => a + (fixed[k] as number), 0);
        const S = cageSum - sumRestInP - outPlaced;
        if (outUnknown.length !== 1 && outUnknown.length !== 2) continue;
        const info: LineSumInfo = {
          band, total, mode: 'outie',
          cages: [...partial.map((k) => ({ k, sum: fixed[k] as number })), ...cagesInfo],
          placedSum: restNotP + outPlaced, targets: outUnknown, value: S,
        };
        if (outUnknown.length === 1) {
          const c = outUnknown[0];
          if (S >= 1 && S <= n && st.cand[c] & bit(S)) {
            return { tech: 'kenken-line-sum', place: { cell: c, digit: S }, pattern: outUnknown, units: [band], sum: info };
          }
        } else {
          const elim = pairSumElims(ctx, st, outUnknown[0], outUnknown[1], S);
          if (elim.length) return { tech: 'kenken-line-sum', elim, pattern: outUnknown, units: [band], sum: info };
        }
      }
    }
  }
  return null;
};

export function applyStep(ctx: Ctx, st: SState, s: Step): SState {
  if (s.place) return place(ctx, st, s.place.cell, s.place.digit);
  return eliminate(st, s.elim ?? []);
}

/** P1~P3 로 끝까지 따라간다. 모순이면 이유 */
function propagate(ctx: Ctx, st: SState, maxSteps = 400): { st: SState; contradiction: string | null; steps: number } {
  let s = st;
  for (let i = 0; i < maxSteps; i++) {
    const why = broken(ctx, s);
    if (why) return { st: s, contradiction: why, steps: i };
    if (isSolved(s)) return { st: s, contradiction: null, steps: i };
    const step = nextStep(ctx, s, 3);
    if (!step) return { st: s, contradiction: null, steps: i };
    s = applyStep(ctx, s, step);
  }
  return { st: s, contradiction: null, steps: maxSteps };
}

const assume: TechFn = (ctx, st) => {
  for (const width of [2, 3]) {
    for (let c = 0; c < ctx.N; c++) {
      if (st.values[c] || popcount(st.cand[c]) !== width) continue;
      for (const d of digitsOf(st.cand[c])) {
        const r = propagate(ctx, place(ctx, st, c, d));
        if (!r.contradiction) continue;
        return {
          tech: 'kenken-assume', elim: [{ cell: c, digit: d }], pattern: [c], units: [], digits: digitsOf(st.cand[c]),
          assume: { cell: c, digit: d, reason: r.contradiction, steps: r.steps },
        };
      }
    }
  }
  return null;
};

export interface TechDef { id: KenkenTech; level: 1 | 2 | 3 | 4; name: string; fn: TechFn }

export const TECHS: TechDef[] = [
  { id: 'kenken-full-house', level: 1, name: '마지막 칸', fn: fullHouse },
  { id: 'kenken-cage-last', level: 1, name: '케이지 마지막 칸', fn: cageLast },
  { id: 'kenken-naked-single', level: 1, name: '후보 하나', fn: nakedSingle },
  { id: 'kenken-hidden-single', level: 1, name: '숨은 싱글', fn: hiddenSingle },
  { id: 'kenken-cage-combo', level: 1, name: '케이지 조합', fn: cageCombo },
  { id: 'kenken-cage-cross', level: 2, name: '케이지 조합 교차', fn: cageCross },
  { id: 'kenken-cage-line', level: 2, name: '케이지 필수 숫자', fn: cageLine },
  { id: 'kenken-naked-pair', level: 3, name: '네이키드 페어', fn: nakedSubset(2) },
  { id: 'kenken-naked-triple', level: 3, name: '네이키드 트리플', fn: nakedSubset(3) },
  { id: 'kenken-line-sum', level: 3, name: '행·열 합 규칙', fn: lineSum },
  { id: 'kenken-assume', level: 4, name: '가정·모순', fn: assume },
];
export const TECH_BY_ID = Object.fromEntries(TECHS.map((t) => [t.id, t])) as Record<KenkenTech, TechDef>;

export function nextStep(ctx: Ctx, st: SState, maxLevel = 4): Step | null {
  for (const t of TECHS) {
    if (t.level > maxLevel) break;
    const s = t.fn(ctx, st);
    if (s) return s;
  }
  return null;
}

export interface HumanResult {
  solved: boolean;
  counts: Record<string, number>;
  level: number;
  hardest: KenkenTech | null;
  steps: number;
}

export function solveHuman(ctx: Ctx, maxSteps = 600): HumanResult {
  let st = initialState(ctx);
  const counts: Record<string, number> = {};
  let steps = 0, solved = false;
  while (steps < maxSteps) {
    if (broken(ctx, st)) break;
    if (isSolved(st)) { solved = true; break; }
    const s = nextStep(ctx, st);
    if (!s) break;
    counts[s.tech] = (counts[s.tech] ?? 0) + 1;
    st = applyStep(ctx, st, s);
    steps++;
  }
  // 가장 높은 단계 중 목록에서 가장 뒤(어려운 쪽)에 있는 기법
  const used = TECHS.filter((t) => counts[t.id]);
  const level = used.reduce((a, t) => Math.max(a, t.level), 0);
  const hardest = used.filter((t) => t.level === level).pop()?.id ?? null;
  return { solved, counts, level, hardest, steps };
}

// ── 전수 탐색 (해 개수) ───────────────────────────
function propagateMut(ctx: Ctx, values: number[], cand: number[]): boolean {
  const { N, n, p } = ctx;
  let changed = true;
  while (changed) {
    changed = false;
    for (let c = 0; c < N; c++) {
      if (values[c]) continue;
      const m = cand[c];
      if (!m) return false;
      if (m & (m - 1)) continue;
      const d = lowest(m);
      values[c] = d;
      for (const q of ctx.peers[c]) {
        if (values[q] === d) return false;
        if (!values[q]) {
          cand[q] &= ~m;
          if (!cand[q]) return false;
        }
      }
      changed = true;
    }
    for (const L of ctx.lines) {
      for (let d = 1; d <= n; d++) {
        let cnt = 0, at = -1;
        for (const c of L.cells) if (cand[c] & bit(d)) { cnt++; at = c; }
        if (!cnt) return false;
        if (cnt === 1 && !values[at] && cand[at] !== bit(d)) { cand[at] = bit(d); changed = true; }
      }
    }
    for (let k = 0; k < p.cages.length; k++) {
      const cells = p.cages[k].cells;
      const allowed = new Array(cells.length).fill(0);
      let any = false;
      for (const t of ctx.tuples[k]) {
        let ok = true;
        for (let i = 0; i < t.length; i++) if (!(cand[cells[i]] & bit(t[i]))) { ok = false; break; }
        if (!ok) continue;
        any = true;
        for (let i = 0; i < t.length; i++) allowed[i] |= bit(t[i]);
      }
      if (!any) return false;
      for (let i = 0; i < cells.length; i++) {
        const nc = cand[cells[i]] & allowed[i];
        if (nc !== cand[cells[i]]) {
          if (!nc) return false;
          cand[cells[i]] = nc;
          changed = true;
        }
      }
    }
  }
  return true;
}

export function searchSolutions(ctx: Ctx, limit: number, nodeLimit = 200000): { sols: string[]; aborted: boolean } {
  const sols: string[] = [];
  let nodes = 0, aborted = false;
  const dfs = (values: number[], cand: number[]) => {
    if (sols.length >= limit || aborted) return;
    if (++nodes > nodeLimit) { aborted = true; return; }
    if (!propagateMut(ctx, values, cand)) return;
    let best = -1, bestCnt = 99;
    for (let c = 0; c < ctx.N; c++) {
      if (values[c]) continue;
      const k = popcount(cand[c]);
      if (k < bestCnt) { bestCnt = k; best = c; }
    }
    if (best < 0) { sols.push(values.join('')); return; }
    for (const d of digitsOf(cand[best])) {
      const v2 = values.slice(), c2 = cand.slice();
      c2[best] = bit(d);
      dfs(v2, c2);
      if (sols.length >= limit || aborted) return;
    }
  };
  dfs(new Array(ctx.N).fill(0), new Array(ctx.N).fill(ctx.full));
  return { sols, aborted };
}

/** 한국어 조사 붙은 칸 이름 */
export const cellJosa = (n: number, c: number, a: string, b: string) => josa(cellName(n, c), a, b);
