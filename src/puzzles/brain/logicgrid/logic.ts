/**
 * 논리 그리드 풀이기 (후보 집합 + 항목마다 서로 다름).
 * dom[i*K + c] = i번 사람의 항목 c 후보 값 (bitmask), c ≥ 1.
 *
 * 기법 (쉬운 것부터):
 *  - direct : 사람이 직접 나오는 단서 ("민준은 교사예요 / 교사가 아니에요")
 *  - elim   : 소거 — 한 사람에게 남은 값이 하나 / 한 값을 가질 수 있는 사람이 하나
 *  - link   : 연결 — 사람이 직접 나오지 않는 단서, '이거나', 순서·이웃·차이 단서를 지금 표와 맞춰 후보를 지움
 *  - case   : 경우 나누기 — 한 칸에 값을 가정하고 위 기법으로 모순이 나면 그 값을 지움
 */
import type { Clue, Ent, LogicGridPuzzle } from './types';

export type Tech = 'direct' | 'elim' | 'link' | 'case';
export const TECH_RANK: Record<Tech, number> = { direct: 0, elim: 1, link: 2, case: 3 };

export interface Grid {
  n: number;
  k: number;
  d: number[];
}

export const pc = (x: number) => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};
export const low = (x: number) => 31 - Math.clz32(x & -x);

export function initGrid(p: LogicGridPuzzle): Grid {
  const n = p.cats[0].values.length, k = p.cats.length;
  const d = new Array(n * k).fill((1 << n) - 1);
  for (let i = 0; i < n; i++) d[i * k] = 1 << i;
  return { n, k, d };
}
const copy = (g: Grid): Grid => ({ n: g.n, k: g.k, d: g.d.slice() });

/** 대상 e 를 가질 수 있는 사람 (bitmask) */
function owners(g: Grid, e: Ent): number {
  const [c, v] = e;
  if (c === 0) return 1 << v;
  let m = 0;
  for (let i = 0; i < g.n; i++) if ((g.d[i * g.k + c] >> v) & 1) m |= 1 << i;
  return m;
}

export const isDirect = (c: Clue) => (c.k === 'is' || c.k === 'not') && (c.a[0] === 0 || c.b[0] === 0);

type R = 'none' | 'changed' | 'contra';

function applyDirect(g: Grid, c: Clue): R {
  if (c.k !== 'is' && c.k !== 'not') return 'none';
  const [pe, ae] = c.a[0] === 0 ? [c.a, c.b] : [c.b, c.a];
  const idx = pe[1] * g.k + ae[0];
  const bit = 1 << ae[1];
  const cur = g.d[idx];
  const nxt = c.k === 'is' ? cur & bit : cur & ~bit;
  if (nxt === 0) return 'contra';
  if (nxt === cur) return 'none';
  g.d[idx] = nxt;
  return 'changed';
}

/** 순서 항목 o 에서 사람 p 가 대상 e 로서 가질 수 있는 값 */
const ranks = (g: Grid, p: number, e: Ent, o: number) => (e[0] === o ? g.d[p * g.k + o] & (1 << e[1]) : g.d[p * g.k + o]);

function relOk(c: Clue, ra: number, rb: number): boolean {
  if (c.k === 'more') return ra > rb;
  if (c.k === 'adj') return Math.abs(ra - rb) === 1;
  if (c.k === 'gap') return ra - rb === c.d;
  return true;
}

/** 순서 단서: 사람 p(대상 a)·q(대상 b)가 될 수 있는 값 쌍이 있는가 */
function orderPairOk(g: Grid, c: Clue & { o: number }, p: number, q: number): boolean {
  if (p === q) return false;
  const A = ranks(g, p, c.a, c.o), B = ranks(g, q, c.b, c.o);
  for (let ra = 0; ra < g.n; ra++) {
    if (!((A >> ra) & 1)) continue;
    for (let rb = 0; rb < g.n; rb++) if ((B >> rb) & 1 && relOk(c, ra, rb)) return true;
  }
  return false;
}

/** 단서 하나로 후보 지우기 (지지 없는 소유자 제거 + 소유자가 정해진 쪽의 순서 값 제거) */
function applyLink(g: Grid, c: Clue): R {
  const ents: Ent[] = c.k === 'or' ? [c.a, c.b, c.c] : [c.a, c.b];
  const own = ents.map((e) => owners(g, e));
  if (own.some((m) => m === 0)) return 'contra';
  const supp = ents.map(() => 0);
  const bitsOf = (m: number) => {
    const out: number[] = [];
    for (let i = 0; i < g.n; i++) if ((m >> i) & 1) out.push(i);
    return out;
  };
  const O = own.map(bitsOf);
  if (c.k === 'or') {
    for (const pa of O[0]) for (const pb of O[1]) for (const pcc of O[2]) {
      if ((pa === pb) !== (pa === pcc)) {
        supp[0] |= 1 << pa;
        supp[1] |= 1 << pb;
        supp[2] |= 1 << pcc;
      }
    }
  } else {
    for (const pa of O[0]) for (const pb of O[1]) {
      const ok = c.k === 'is' ? pa === pb : c.k === 'not' ? pa !== pb : orderPairOk(g, c, pa, pb);
      if (ok) {
        supp[0] |= 1 << pa;
        supp[1] |= 1 << pb;
      }
    }
  }
  let changed = false;
  for (let t = 0; t < ents.length; t++) {
    const [ec, ev] = ents[t];
    const bad = own[t] & ~supp[t];
    if (!bad) continue;
    if (ec === 0) return 'contra';
    for (let i = 0; i < g.n; i++) {
      if (!((bad >> i) & 1)) continue;
      const idx = i * g.k + ec;
      g.d[idx] &= ~(1 << ev);
      if (!g.d[idx]) return 'contra';
      changed = true;
    }
  }
  // 순서 단서: 소유자가 하나로 정해진 쪽의 값 후보를 줄인다
  if (c.k === 'more' || c.k === 'adj' || c.k === 'gap') {
    for (let t = 0; t < 2; t++) {
      const om = owners(g, ents[t]);
      if (pc(om) !== 1) continue;
      const p = low(om);
      const other = owners(g, ents[1 - t]);
      const idx = p * g.k + c.o;
      let keep = 0;
      for (let r = 0; r < g.n; r++) {
        if (!((ranks(g, p, ents[t], c.o) >> r) & 1)) continue;
        let ok = false;
        for (let q = 0; q < g.n && !ok; q++) {
          if (q === p || !((other >> q) & 1)) continue;
          const Q = ranks(g, q, ents[1 - t], c.o);
          for (let r2 = 0; r2 < g.n && !ok; r2++) if ((Q >> r2) & 1 && (t === 0 ? relOk(c, r, r2) : relOk(c, r2, r))) ok = true;
        }
        if (ok) keep |= 1 << r;
      }
      const nxt = g.d[idx] & keep;
      if (nxt !== g.d[idx]) {
        if (!nxt) return 'contra';
        g.d[idx] = nxt;
        changed = true;
      }
    }
  }
  return changed ? 'changed' : 'none';
}

export interface ElimHit {
  kind: 'naked' | 'hidden';
  i: number;
  c: number;
  v: number;
}

/** 소거 한 번 (가장 먼저 찾은 것). 모순이면 'contra' */
function elimOnce(g: Grid): ElimHit | 'contra' | null {
  const { n, k, d } = g;
  for (let c = 1; c < k; c++) {
    for (let i = 0; i < n; i++) {
      const x = d[i * k + c];
      if (!x) return 'contra';
      if (pc(x) !== 1) continue;
      for (let j = 0; j < n; j++) {
        if (j !== i && d[j * k + c] & x) {
          for (let jj = 0; jj < n; jj++) if (jj !== i) d[jj * k + c] &= ~x;
          for (let jj = 0; jj < n; jj++) if (!d[jj * k + c]) return 'contra';
          return { kind: 'naked', i, c, v: low(x) };
        }
      }
    }
    for (let v = 0; v < n; v++) {
      let m = 0;
      for (let i = 0; i < n; i++) if ((d[i * k + c] >> v) & 1) m |= 1 << i;
      if (!m) return 'contra';
      if (pc(m) === 1) {
        const i = low(m);
        if (d[i * k + c] !== 1 << v) {
          d[i * k + c] = 1 << v;
          return { kind: 'hidden', i, c, v };
        }
      }
    }
  }
  return null;
}

export interface TraceStep {
  tech: Tech;
  /** 쓴 단서 번호 (소거면 -1) */
  clue: number;
  elim?: ElimHit;
  /** 경우 나누기: 가정한 칸과 값, 모순을 낸 단서 */
  assume?: { i: number; c: number; v: number; contraClue: number };
  /** 이 수로 새로 정해진 칸 [사람, 항목] */
  fixed: [number, number][];
}

export interface RunResult {
  g: Grid;
  contra: boolean;
  /** 모순을 낸 단서 (-1 = 소거/모두 다름) */
  contraClue: number;
  steps: TraceStep[];
}

export interface RunOpts {
  maxTech: Tech;
  trace?: boolean;
  /** 이 칸들 중 하나가 새로 정해지면 멈춤 (힌트용) */
  stopWhenFixed?: (i: number, c: number) => boolean;
}

const singles = (g: Grid) => g.d.map((x, idx) => (idx % g.k !== 0 && pc(x) === 1 ? 1 : 0));

function newlyFixed(g: Grid, before: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let idx = 0; idx < g.d.length; idx++) {
    if (idx % g.k === 0) continue;
    if (!before[idx] && pc(g.d[idx]) === 1) out.push([Math.floor(idx / g.k), idx % g.k]);
  }
  return out;
}

/** 기법을 쉬운 것부터 하나씩 적용, 더 진행이 없을 때까지 */
export function run(p: LogicGridPuzzle, g0: Grid, opts: RunOpts): RunResult {
  const g = copy(g0);
  const steps: TraceStep[] = [];
  const max = TECH_RANK[opts.maxTech];
  const clues = p.clues;
  for (;;) {
    const before = opts.trace || opts.stopWhenFixed ? singles(g) : [];
    let step: TraceStep | null = null;
    // direct
    for (let ci = 0; ci < clues.length && !step; ci++) {
      if (!isDirect(clues[ci])) continue;
      const r = applyDirect(g, clues[ci]);
      if (r === 'contra') return { g, contra: true, contraClue: ci, steps };
      if (r === 'changed') step = { tech: 'direct', clue: ci, fixed: [] };
    }
    if (!step && max >= 1) {
      const e = elimOnce(g);
      if (e === 'contra') return { g, contra: true, contraClue: -1, steps };
      if (e) step = { tech: 'elim', clue: -1, elim: e, fixed: [] };
    }
    if (!step && max >= 2) {
      for (let ci = 0; ci < clues.length && !step; ci++) {
        if (isDirect(clues[ci])) continue;
        const r = applyLink(g, clues[ci]);
        if (r === 'contra') return { g, contra: true, contraClue: ci, steps };
        if (r === 'changed') step = { tech: 'link', clue: ci, fixed: [] };
      }
    }
    if (!step && max >= 3) {
      outer: for (let c = 1; c < g.k; c++) {
        for (let i = 0; i < g.n; i++) {
          const x = g.d[i * g.k + c];
          if (pc(x) < 2) continue;
          for (let v = 0; v < g.n; v++) {
            if (!((x >> v) & 1)) continue;
            const h = copy(g);
            h.d[i * g.k + c] = 1 << v;
            const r = run(p, h, { maxTech: 'link' });
            if (r.contra) {
              g.d[i * g.k + c] &= ~(1 << v);
              step = { tech: 'case', clue: r.contraClue, assume: { i, c, v, contraClue: r.contraClue }, fixed: [] };
              break outer;
            }
          }
        }
      }
    }
    if (!step) return { g, contra: false, contraClue: -1, steps };
    if (opts.trace || opts.stopWhenFixed) {
      step.fixed = newlyFixed(g, before);
      if (opts.trace) steps.push(step);
      if (opts.stopWhenFixed && step.fixed.some(([i, c]) => opts.stopWhenFixed!(i, c))) {
        if (!opts.trace) steps.push(step);
        return { g, contra: false, contraClue: -1, steps };
      }
    }
  }
}

/** 지금 후보만으로 단서 ci 가 이미 깨졌는가 */
export function clueBroken(p: LogicGridPuzzle, g: Grid, ci: number): boolean {
  const c = p.clues[ci];
  const h = copy(g);
  return (isDirect(c) ? applyDirect(h, c) : applyLink(h, c)) === 'contra';
}

export const isSolved =(g: Grid) => g.d.every((x, idx) => idx % g.k === 0 || pc(x) === 1);

/** 완성된 배정이 모든 단서를 만족하는가. A[i][c] (c=0 은 i) */
export function satisfies(p: LogicGridPuzzle, A: number[][]): boolean {
  const n = A.length;
  const ownerOf = (e: Ent) => (e[0] === 0 ? e[1] : A.findIndex((row) => row[e[0]] === e[1]));
  for (let c = 1; c < p.cats.length; c++) {
    const seen = new Set(A.map((r) => r[c]));
    if (seen.size !== n || [...seen].some((v) => v < 0 || v >= n)) return false;
  }
  for (const cl of p.clues) {
    const a = ownerOf(cl.a), b = ownerOf(cl.b);
    switch (cl.k) {
      case 'is': if (a !== b) return false; break;
      case 'not': if (a === b) return false; break;
      case 'or': if ((a === b) === (a === ownerOf(cl.c))) return false; break;
      default: if (a === b || !relOk(cl, A[a][cl.o], A[b][cl.o])) return false;
    }
  }
  return true;
}

const toRows = (g: Grid) => Array.from({ length: g.n }, (_, i) => Array.from({ length: g.k }, (_, c) => (c === 0 ? i : low(g.d[i * g.k + c]))));

/** 해 개수 (limit 까지): 전파(direct/elim/link) + 분기 */
export function countSolutions(p: LogicGridPuzzle, limit: number, start?: Grid): number {
  let count = 0;
  const dfs = (g0: Grid) => {
    if (count >= limit) return;
    const r = run(p, g0, { maxTech: 'link' });
    if (r.contra) return;
    const g = r.g;
    let best = -1, bestPc = 99;
    for (let idx = 0; idx < g.d.length; idx++) {
      if (idx % g.k === 0) continue;
      const c = pc(g.d[idx]);
      if (c > 1 && c < bestPc) {
        bestPc = c;
        best = idx;
      }
    }
    if (best < 0) {
      if (satisfies(p, toRows(g))) count++;
      return;
    }
    const x = g.d[best];
    for (let v = 0; v < g.n && count < limit; v++) {
      if (!((x >> v) & 1)) continue;
      const h = copy(g);
      h.d[best] = 1 << v;
      dfs(h);
    }
  };
  dfs(start ?? initGrid(p));
  return count;
}

/** 해를 하나 찾아 sol 형식(사람별 c≥1 값)으로 */
export function rowsFromGrid(g: Grid): number[][] {
  return toRows(g).map((r) => r.slice(1));
}
