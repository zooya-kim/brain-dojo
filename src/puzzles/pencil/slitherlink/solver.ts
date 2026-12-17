/**
 * 슬리더링크 솔버.
 *  - countSolutions: 전수 탐색(기본 전파 + 백트래킹). 고리가 하나뿐이어야 한다는 조건을 경로 끝 추적으로 강제한다.
 *  - 사람 기법 솔버: 항상 가장 쉬운 단계부터 시도한다.
 *      P1 기본  : 0 주변, 숫자 완성, 꼭짓점 규칙(선은 0개 또는 2개), 모서리 패턴(1·2·3), 붙은 3-3
 *      P2 중급  : 꼭짓점으로 들어오는/나가는 선(선 연속성), 작은 고리 방지
 *      P3 고급  : 안/밖 색칠, 바깥 홀짝(패리티), 색칠과 숫자
 *      P4 가정  : 변 하나를 가정 → P1~P3로 전파 → 모순이면 반대
 * 변 상태 배열: 0 = 미정, 1 = 선, 2 = ×
 */
import { type Geo, geoOf, parseClues } from './geo';
import type { SlitherPuzzle } from './types';

export type TechId =
  | 'sl-zero' | 'sl-clue-done' | 'sl-clue-fill' | 'sl-dot-full' | 'sl-dot-dead' | 'sl-dot-extend' | 'sl-corner' | 'sl-33'
  | 'sl-corner-in' | 'sl-corner-out' | 'sl-loop'
  | 'sl-inout' | 'sl-parity' | 'sl-inout-clue'
  | 'sl-assume';

export const TECH: Record<TechId, { level: 1 | 2 | 3 | 4; name: string }> = {
  'sl-zero': { level: 1, name: '0 주변 지우기' },
  'sl-clue-done': { level: 1, name: '숫자 채움 완료' },
  'sl-clue-fill': { level: 1, name: '남은 변 모두 선' },
  'sl-dot-full': { level: 1, name: '꼭짓점의 선 두 개' },
  'sl-dot-dead': { level: 1, name: '막다른 꼭짓점' },
  'sl-dot-extend': { level: 1, name: '선 이어 가기' },
  'sl-corner': { level: 1, name: '모서리 패턴' },
  'sl-33': { level: 1, name: '3-3 패턴' },
  'sl-corner-in': { level: 2, name: '꼭짓점으로 들어오는 선' },
  'sl-corner-out': { level: 2, name: '꼭짓점에서 나가는 선' },
  'sl-loop': { level: 2, name: '작은 고리 방지' },
  'sl-inout': { level: 3, name: '안/밖 색칠' },
  'sl-parity': { level: 3, name: '바깥 홀짝(패리티)' },
  'sl-inout-clue': { level: 3, name: '색칠과 숫자' },
  'sl-assume': { level: 4, name: '가정과 모순' },
};

export type Fail =
  | { kind: 'clue'; cell: number }
  | { kind: 'dot'; dot: number }
  | { kind: 'loop' }
  | { kind: 'color' };

export interface Step {
  tech: TechId;
  /** 이 단계가 정하는 변 [변, 1 선 | 2 ×] */
  sets: [number, 1 | 2][];
  cells: number[];
  dots: number[];
  /** 근거가 되는 (이미 정해진) 변 */
  edges: number[];
  /** 모서리 기법: 칸의 꼭짓점 번호 0 왼위 1 오른위 2 왼아래 3 오른아래 */
  corner?: number;
  clue?: number;
  /** 색칠 기법: 두 칸(판 밖 = -1)과 그 사이를 잇는 칸 사슬, 건넌 선 개수 */
  chain?: number[];
  crossings?: number;
  /** 가정 */
  assume?: { e: number; v: 1 | 2; fail: Fail };
}

// ── 칸 모서리 보조표 ─────────────────────────
/** 꼭짓점 k 에 닿는 칸 변 (cellEdges 인덱스) */
export const PAIR = [[0, 2], [0, 3], [1, 2], [1, 3]];
/** 꼭짓점 k 에 닿지 않는 칸 변 */
export const FAR = [[1, 3], [1, 2], [0, 3], [0, 2]];

interface Ctx {
  g: Geo;
  clues: number[];
  /** cornerOut[x*4+k]: 칸 x 의 꼭짓점 k 에서 칸 바깥으로 나가는 변 (0~2개) */
  cornerOut: number[][];
}

const ctxCache = new Map<string, Ctx>();
export function ctxOf(p: SlitherPuzzle): Ctx {
  const key = `${p.w}x${p.h}:${p.clues}`;
  const hit = ctxCache.get(key);
  if (hit) return hit;
  const g = geoOf(p.w, p.h);
  const cornerOut: number[][] = [];
  for (let x = 0; x < g.nc; x++) {
    const ce = g.cellEdges[x];
    for (let k = 0; k < 4; k++) {
      const d = g.cellDots[x][k];
      const a = ce[PAIR[k][0]];
      const b = ce[PAIR[k][1]];
      cornerOut.push(g.dotEdges[d].filter((e) => e !== a && e !== b));
    }
  }
  const ctx = { g, clues: parseClues(p), cornerOut };
  if (ctxCache.size > 200) ctxCache.clear();
  ctxCache.set(key, ctx);
  return ctx;
}

// ── 빠른 전파 (해 세기·가정 시험용) ─────────────────

interface Work {
  ed: Int8Array;
  deg: Int8Array;
  unkD: Int8Array;
  linC: Int8Array;
  unkC: Int8Array;
  partner: Int32Array;
  plen: Int32Array;
  lines: number;
  closed: boolean;
  swept: boolean;
  fail: Fail | null;
  q: number[];
}

function cloneWork(w: Work): Work {
  return {
    ed: w.ed.slice(), deg: w.deg.slice(), unkD: w.unkD.slice(), linC: w.linC.slice(), unkC: w.unkC.slice(),
    partner: w.partner.slice(), plen: w.plen.slice(), lines: w.lines, closed: w.closed, swept: w.swept, fail: null, q: [],
  };
}

function workFrom(ctx: Ctx, ed: Int8Array): Work | null {
  const { g } = ctx;
  const w: Work = {
    ed: new Int8Array(g.ne), deg: new Int8Array(g.nd), unkD: new Int8Array(g.nd), linC: new Int8Array(g.nc), unkC: new Int8Array(g.nc),
    partner: new Int32Array(g.nd).fill(-1), plen: new Int32Array(g.nd), lines: 0, closed: false, swept: false, fail: null, q: [],
  };
  for (let d = 0; d < g.nd; d++) w.unkD[d] = g.dotEdges[d].length;
  for (let x = 0; x < g.nc; x++) w.unkC[x] = 4;
  for (let x = 0; x < g.nc; x++) w.q.push(x);
  for (let d = 0; d < g.nd; d++) w.q.push(g.nc + d);
  // × 먼저, 선은 나중에 (선은 경로 추적을 거친다)
  for (let e = 0; e < g.ne; e++) if (ed[e] === 2 && !setE(ctx, w, e, 2)) return null;
  for (let e = 0; e < g.ne; e++) if (ed[e] === 1 && !setE(ctx, w, e, 1)) return null;
  return w;
}

function setE(ctx: Ctx, w: Work, e: number, v: 1 | 2): boolean {
  const cur = w.ed[e];
  if (cur !== 0) {
    if (cur === v) return true;
    w.fail = { kind: 'dot', dot: ctx.g.edgeDots[e][0] };
    return false;
  }
  const { g } = ctx;
  const [a, b] = g.edgeDots[e];
  const [c1, c2] = g.edgeCells[e];
  w.ed[e] = v;
  w.unkD[a]--;
  w.unkD[b]--;
  if (c1 >= 0) w.unkC[c1]--;
  if (c2 >= 0) w.unkC[c2]--;
  w.q.push(g.nc + a, g.nc + b);
  if (c1 >= 0) w.q.push(c1);
  if (c2 >= 0) w.q.push(c2);
  if (v === 2) return true;
  if (w.closed) {
    w.fail = { kind: 'loop' };
    return false;
  }
  if (w.deg[a] >= 2) {
    w.fail = { kind: 'dot', dot: a };
    return false;
  }
  if (w.deg[b] >= 2) {
    w.fail = { kind: 'dot', dot: b };
    return false;
  }
  const ea = w.deg[a] === 0 ? a : w.partner[a];
  const la = w.deg[a] === 0 ? 0 : w.plen[a];
  const eb = w.deg[b] === 0 ? b : w.partner[b];
  const lb = w.deg[b] === 0 ? 0 : w.plen[b];
  w.deg[a]++;
  w.deg[b]++;
  w.lines++;
  if (c1 >= 0) w.linC[c1]++;
  if (c2 >= 0) w.linC[c2]++;
  if (ea === b) {
    // 고리가 닫힌다: 모든 선이 이 고리에 있어야 한다
    if (la + 1 !== w.lines) {
      w.fail = { kind: 'loop' };
      return false;
    }
    w.closed = true;
    return true;
  }
  w.partner[ea] = eb;
  w.partner[eb] = ea;
  w.plen[ea] = w.plen[eb] = la + lb + 1;
  // 작은 고리 방지: 두 끝이 이웃이고 다른 선이 남아 있으면 그 변은 ×
  const e2 = g.edgeBetween(ea, eb);
  if (e2 >= 0 && w.ed[e2] === 0 && la + lb + 1 < w.lines) return setE(ctx, w, e2, 2);
  return true;
}

function propagate(ctx: Ctx, w: Work): boolean {
  const { g, clues } = ctx;
  for (;;) {
    while (w.q.length) {
      const it = w.q.pop()!;
      if (it < g.nc) {
        const n = clues[it];
        if (n < 0) continue;
        const L = w.linC[it];
        const U = w.unkC[it];
        if (L > n || L + U < n) {
          w.fail = { kind: 'clue', cell: it };
          return false;
        }
        if (U > 0 && (L === n || L + U === n)) {
          const v = L === n ? 2 : 1;
          for (const e of g.cellEdges[it]) if (w.ed[e] === 0 && !setE(ctx, w, e, v)) return false;
        }
      } else {
        const d = it - g.nc;
        const L = w.deg[d];
        const U = w.unkD[d];
        if (L === 1 && U === 0) {
          w.fail = { kind: 'dot', dot: d };
          return false;
        }
        if (U === 0) continue;
        if (L === 2 || (L === 0 && U === 1)) {
          for (const e of g.dotEdges[d]) if (w.ed[e] === 0 && !setE(ctx, w, e, 2)) return false;
        } else if (L === 1 && U === 1) {
          for (const e of g.dotEdges[d]) if (w.ed[e] === 0 && !setE(ctx, w, e, 1)) return false;
        }
      }
    }
    if (w.closed && !w.swept) {
      w.swept = true;
      for (let e = 0; e < g.ne; e++) if (w.ed[e] === 0 && !setE(ctx, w, e, 2)) return false;
      continue;
    }
    return true;
  }
}

/** 전수 탐색으로 해를 limit 개까지 센다 */
export function countSolutionsP(p: SlitherPuzzle, limit: number, out?: { solution?: Int8Array }): number {
  const ctx = ctxOf(p);
  const w0 = workFrom(ctx, new Int8Array(ctx.g.ne));
  if (!w0) return 0;
  let count = 0;
  const { g, clues } = ctx;
  /** 기본 전파 + (모든 해에 성립하는) P2·P3 추론을 고정점까지 — 가지 수를 크게 줄인다 */
  const comp = new Int32Array(g.nd);
  const stack: number[] = [];
  /** 모든 선과 아직 선이 없는 단서 칸이 ×가 아닌 변으로 한 덩어리에 이어져 있어야 고리 하나가 된다 */
  const connected = (w: Work): boolean => {
    if (w.lines === 0) return true;
    comp.fill(0);
    let start = -1;
    for (let d = 0; d < g.nd; d++) if (w.deg[d] > 0) { start = d; break; }
    comp[start] = 1;
    stack.length = 0;
    stack.push(start);
    while (stack.length) {
      const d = stack.pop()!;
      for (const e of g.dotEdges[d]) {
        if (w.ed[e] === 2) continue;
        const [a, b] = g.edgeDots[e];
        const o = a === d ? b : a;
        if (!comp[o]) {
          comp[o] = 1;
          stack.push(o);
        }
      }
    }
    for (let d = 0; d < g.nd; d++) if (w.deg[d] > 0 && !comp[d]) return false;
    for (let x = 0; x < g.nc; x++) {
      if (clues[x] <= 0 || w.linC[x] > 0) continue;
      const ds = g.cellDots[x];
      if (!ds.some((d) => comp[d])) return false;
    }
    return true;
  };
  const strong = (w: Work): boolean => {
    for (;;) {
      if (!propagate(ctx, w)) return false;
      if (w.closed) return true;
      if (!connected(w)) return false;
      const s = findP2(ctx, w.ed, w) ?? findP3(ctx, w.ed);
      if (s) {
        for (const [e, v] of s.sets) if (!setE(ctx, w, e, v)) return false;
        continue;
      }
      // 실패 변수 탐색: 한쪽 값이 바로 모순이면 반대쪽으로 정한다
      let progress = false;
      for (let e = 0; e < g.ne && !progress; e++) {
        if (w.ed[e] !== 0) continue;
        for (const v of [1, 2] as const) {
          const t = cloneWork(w);
          if (!setE(ctx, t, e, v) || !propagate(ctx, t) || !connected(t)) {
            if (!setE(ctx, w, e, v === 1 ? 2 : 1)) return false;
            progress = true;
            break;
          }
        }
      }
      if (!progress) return true;
    }
  };
  const rec = (w: Work): void => {
    if (count >= limit) return;
    if (!strong(w)) return;
    if (w.closed) {
      count++;
      if (out && !out.solution) out.solution = w.ed.slice();
      return;
    }
    // 가지 고르기: 경로 끝에서 미정 변이 가장 적은 곳
    let be = -1;
    let best = 9;
    for (let d = 0; d < g.nd; d++) {
      if (w.deg[d] === 1 && w.unkD[d] < best) {
        best = w.unkD[d];
        for (const e of g.dotEdges[d]) if (w.ed[e] === 0) { be = e; break; }
        if (best <= 2) break;
      }
    }
    if (be < 0) {
      // 선이 아직 없음: 남은 요구가 가장 큰 단서 칸
      let bx = -1;
      let need = 0;
      for (let x = 0; x < g.nc; x++) {
        const n = clues[x];
        if (n > 0 && w.unkC[x] > 0 && n - w.linC[x] > need) {
          need = n - w.linC[x];
          bx = x;
        }
      }
      if (bx >= 0) {
        for (const e of g.cellEdges[bx]) if (w.ed[e] === 0) { be = e; break; }
      } else {
        if (w.lines > 0) return;
        // 단서가 없는 판: 아무 미정 변
        for (let e = 0; e < g.ne; e++) if (w.ed[e] === 0) { be = e; break; }
      }
    }
    if (be < 0) return;
    const w1 = cloneWork(w);
    if (setE(ctx, w1, be, 1)) rec(w1);
    if (count >= limit) return;
    if (setE(ctx, w, be, 2)) rec(w);
  };
  rec(w0);
  return count;
}

/** 시험 전파: 모순이면 그 이유, 아니면 null (+ 전파된 상태) */
function trial(ctx: Ctx, ed: Int8Array, e: number, v: 1 | 2): { fail: Fail | null; ed?: Int8Array } {
  const w = workFrom(ctx, ed);
  if (!w) return { fail: { kind: 'loop' } };
  if (!setE(ctx, w, e, v) || !propagate(ctx, w)) return { fail: w.fail ?? { kind: 'loop' } };
  return { fail: null, ed: w.ed };
}

// ── 사람 기법 솔버 ─────────────────────────────

interface Counts {
  linC: Int8Array;
  unkC: Int8Array;
  deg: Int8Array;
  unkD: Int8Array;
  lines: number;
}

function countsOf(g: Geo, ed: Int8Array): Counts {
  const c: Counts = { linC: new Int8Array(g.nc), unkC: new Int8Array(g.nc), deg: new Int8Array(g.nd), unkD: new Int8Array(g.nd), lines: 0 };
  for (let e = 0; e < g.ne; e++) {
    const v = ed[e];
    if (v === 2) continue;
    const [a, b] = g.edgeDots[e];
    const [x, y] = g.edgeCells[e];
    if (v === 1) {
      c.lines++;
      c.deg[a]++;
      c.deg[b]++;
      if (x >= 0) c.linC[x]++;
      if (y >= 0) c.linC[y]++;
    } else {
      c.unkD[a]++;
      c.unkD[b]++;
      if (x >= 0) c.unkC[x]++;
      if (y >= 0) c.unkC[y]++;
    }
  }
  return c;
}

/** 경로 끝 짝과 경로 길이 */
function pathsOf(g: Geo, ed: Int8Array, deg: Int8Array): { partner: Int32Array; plen: Int32Array } {
  const partner = new Int32Array(g.nd).fill(-1);
  const plen = new Int32Array(g.nd);
  for (let d = 0; d < g.nd; d++) {
    if (deg[d] !== 1 || partner[d] >= 0) continue;
    let cur = d;
    let prev = -1;
    let len = 0;
    for (;;) {
      let next = -1;
      for (const e of g.dotEdges[cur]) {
        if (e !== prev && ed[e] === 1) {
          next = e;
          break;
        }
      }
      if (next < 0) break;
      const [a, b] = g.edgeDots[next];
      cur = a === cur ? b : a;
      prev = next;
      len++;
    }
    partner[d] = cur;
    partner[cur] = d;
    plen[d] = plen[cur] = len;
  }
  return { partner, plen };
}

function pathEdges(g: Geo, ed: Int8Array, start: number): number[] {
  const out: number[] = [];
  let cur = start;
  let prev = -1;
  for (;;) {
    let next = -1;
    for (const e of g.dotEdges[cur]) if (e !== prev && ed[e] === 1) { next = e; break; }
    if (next < 0) return out;
    out.push(next);
    const [a, b] = g.edgeDots[next];
    cur = a === cur ? b : a;
    prev = next;
  }
}

const unknownOf = (ed: Int8Array, es: number[]) => es.filter((e) => ed[e] === 0);

function mk(tech: TechId, sets: [number, 1 | 2][], extra: Partial<Step> = {}): Step {
  return { tech, sets, cells: [], dots: [], edges: [], ...extra };
}

/** P1: all=true 면 찾은 것 전부 */
function findP1(ctx: Ctx, ed: Int8Array, cn: Counts, all: boolean): Step[] {
  const { g, clues, cornerOut } = ctx;
  const out: Step[] = [];
  const done = () => !all && out.length > 0;
  // 0 주변, 숫자 완성
  for (let x = 0; x < g.nc; x++) {
    const n = clues[x];
    if (n < 0 || cn.unkC[x] === 0) continue;
    const unk = unknownOf(ed, g.cellEdges[x]);
    if (n === 0) out.push(mk('sl-zero', unk.map((e) => [e, 2]), { cells: [x], clue: n }));
    else if (cn.linC[x] === n) out.push(mk('sl-clue-done', unk.map((e) => [e, 2]), { cells: [x], clue: n, edges: g.cellEdges[x].filter((e) => ed[e] === 1) }));
    else if (cn.linC[x] + cn.unkC[x] === n) out.push(mk('sl-clue-fill', unk.map((e) => [e, 1]), { cells: [x], clue: n, edges: g.cellEdges[x].filter((e) => ed[e] === 2) }));
    if (done()) return out;
  }
  // 꼭짓점 규칙
  for (let d = 0; d < g.nd; d++) {
    const U = cn.unkD[d];
    if (U === 0) continue;
    const L = cn.deg[d];
    const unk = unknownOf(ed, g.dotEdges[d]);
    const known = g.dotEdges[d].filter((e) => ed[e] !== 0);
    if (L === 2) out.push(mk('sl-dot-full', unk.map((e) => [e, 2]), { dots: [d], edges: known }));
    else if (L === 0 && U === 1) out.push(mk('sl-dot-dead', [[unk[0], 2]], { dots: [d], edges: known }));
    else if (L === 1 && U === 1) out.push(mk('sl-dot-extend', [[unk[0], 1]], { dots: [d], edges: known }));
    if (done()) return out;
  }
  // 모서리 패턴: 칸 바깥쪽 두 변이 모두 ×(또는 판 밖)인 꼭짓점
  for (let x = 0; x < g.nc; x++) {
    const n = clues[x];
    if (n < 1 || n > 3) continue;
    const ce = g.cellEdges[x];
    for (let k = 0; k < 4; k++) {
      const outs = cornerOut[x * 4 + k];
      if (!outs.every((e) => ed[e] === 2)) continue;
      const d = g.cellDots[x][k];
      const sets: [number, 1 | 2][] = [];
      if (n === 1 || n === 3) {
        for (const i of PAIR[k]) if (ed[ce[i]] === 0) sets.push([ce[i], n === 3 ? 1 : 2]);
      } else {
        for (const s of [k ^ 1, k ^ 2]) {
          const o = cornerOut[x * 4 + s];
          const unk = unknownOf(ed, o);
          if (unk.length !== 1) continue;
          const lines = o.filter((e) => ed[e] === 1).length;
          // 옆 꼭짓점에는 칸에서 선이 정확히 하나 오므로 바깥 변도 정확히 하나가 선
          if (lines === 1) sets.push([unk[0], 2]);
          else if (lines === 0) sets.push([unk[0], 1]);
        }
      }
      if (sets.length) {
        out.push(mk('sl-corner', sets, { cells: [x], dots: [d], edges: outs, corner: k, clue: n }));
        if (done()) return out;
      }
    }
  }
  // 3-3
  for (let x = 0; x < g.nc; x++) {
    if (clues[x] !== 3) continue;
    const r = Math.floor(x / g.w);
    const c = x % g.w;
    const ce = g.cellEdges[x];
    const cand: [number, number[], number[]][] = [];
    if (c + 1 < g.w && clues[x + 1] === 3) {
      const y = x + 1;
      const xs: number[] = [];
      if (r > 0) xs.push(g.cellEdges[x - g.w][3]);
      if (r + 1 < g.h) xs.push(g.cellEdges[x + g.w][3]);
      cand.push([y, [ce[2], ce[3], g.cellEdges[y][3]], xs]);
    }
    if (r + 1 < g.h && clues[x + g.w] === 3) {
      const y = x + g.w;
      const xs: number[] = [];
      if (c > 0) xs.push(g.cellEdges[x - 1][1]);
      if (c + 1 < g.w) xs.push(g.cellEdges[x + 1][1]);
      cand.push([y, [ce[0], ce[1], g.cellEdges[y][1]], xs]);
    }
    if (r + 1 < g.h && c + 1 < g.w && clues[x + g.w + 1] === 3) {
      const y = x + g.w + 1;
      cand.push([y, [ce[0], ce[2], g.cellEdges[y][1], g.cellEdges[y][3]], []]);
    }
    if (r + 1 < g.h && c > 0 && clues[x + g.w - 1] === 3) {
      const y = x + g.w - 1;
      cand.push([y, [ce[0], ce[3], g.cellEdges[y][1], g.cellEdges[y][2]], []]);
    }
    for (const [y, ln, xs] of cand) {
      const sets: [number, 1 | 2][] = [
        ...unknownOf(ed, ln).map((e) => [e, 1] as [number, 1]),
        ...unknownOf(ed, xs).map((e) => [e, 2] as [number, 2]),
      ];
      if (sets.length) {
        out.push(mk('sl-33', sets, { cells: [x, y], clue: 3 }));
        if (done()) return out;
      }
    }
  }
  return out;
}

function findP2(ctx: Ctx, ed: Int8Array, cn: Counts): Step | null {
  const { g, clues, cornerOut } = ctx;
  for (let x = 0; x < g.nc; x++) {
    const n = clues[x];
    if (n < 1 || n > 3) continue;
    const ce = g.cellEdges[x];
    for (let k = 0; k < 4; k++) {
      const outs = cornerOut[x * 4 + k];
      const L = outs.filter((e) => ed[e] === 1).length;
      const U = outs.filter((e) => ed[e] === 0).length;
      const d = g.cellDots[x][k];
      // 꼭짓점으로 들어오는 선
      if (L === 1) {
        const diff = U === 0;
        const sets: [number, 1 | 2][] = [];
        if (n === 3) for (const i of FAR[k]) { if (ed[ce[i]] === 0) sets.push([ce[i], 1]); }
        else if (n === 1 && diff) for (const i of FAR[k]) { if (ed[ce[i]] === 0) sets.push([ce[i], 2]); }
        else if (n === 2 && diff) {
          const o2 = cornerOut[x * 4 + (3 - k)];
          const u2 = unknownOf(ed, o2);
          const l2 = o2.filter((e) => ed[e] === 1).length;
          if (u2.length === 1) {
            if (l2 === 1) sets.push([u2[0], 2]);
            else if (2 - l2 - u2.length === 1) sets.push([u2[0], 1]);
          }
        }
        if (sets.length) return mk('sl-corner-in', sets, { cells: [x], dots: [d], edges: outs.filter((e) => ed[e] !== 0), corner: k, clue: n });
      }
      // 꼭짓점에서 나가는 선: 먼 두 변이 정해져 이 꼭짓점의 두 변 중 정확히 하나가 선
      const far = FAR[k].map((i) => ce[i]);
      if (far.every((e) => ed[e] !== 0) && U === 1) {
        const fl = far.filter((e) => ed[e] === 1).length;
        const pairUnknown = PAIR[k].some((i) => ed[ce[i]] === 0);
        if (n - fl === 1 && pairUnknown) {
          const u = unknownOf(ed, outs)[0];
          const X = 2 - L - U;
          if (L === 1) return mk('sl-corner-out', [[u, 2]], { cells: [x], dots: [d], edges: [...far, ...outs.filter((e) => ed[e] !== 0)], corner: k, clue: n });
          if (X === 1) return mk('sl-corner-out', [[u, 1]], { cells: [x], dots: [d], edges: [...far, ...outs.filter((e) => ed[e] !== 0)], corner: k, clue: n });
        }
      }
    }
  }
  // 작은 고리 방지
  const { partner, plen } = pathsOf(g, ed, cn.deg);
  for (let a = 0; a < g.nd; a++) {
    const b = partner[a];
    if (b < 0 || a > b || cn.deg[a] !== 1) continue;
    const e = g.edgeBetween(a, b);
    if (e < 0 || ed[e] !== 0) continue;
    const pe = pathEdges(g, ed, a);
    if (plen[a] < cn.lines) return mk('sl-loop', [[e, 2]], { dots: [a, b], edges: pe });
    // 모든 선이 이 경로에 있을 때: 닫으면 덜 채운 숫자가 남는 경우에만 × (닫아서 맞는다고 그게 유일한 답은 아니다)
    const [c1, c2] = g.edgeCells[e];
    let ok = true;
    for (let x = 0; x < g.nc && ok; x++) {
      if (clues[x] < 0) continue;
      const add = x === c1 || x === c2 ? 1 : 0;
      if (cn.linC[x] + add !== clues[x]) ok = false;
    }
    if (!ok) return mk('sl-loop', [[e, 2]], { dots: [a, b], edges: pe });
  }
  return null;
}

/** 칸 색칠: 판 밖 = 노드 nc. 선 = 색이 다름, × = 색이 같음 */
function colorUF(g: Geo, ed: Int8Array) {
  const n = g.nc + 1;
  const par = new Int32Array(n);
  const pty = new Int8Array(n);
  for (let i = 0; i < n; i++) par[i] = i;
  const find = (x: number): number => {
    let p = 0;
    let r = x;
    while (par[r] !== r) {
      p ^= pty[r];
      r = par[r];
    }
    // 경로 압축 (패리티 포함)
    let y = x;
    let py = p;
    while (par[y] !== y) {
      const nx = par[y];
      const np = py ^ pty[y];
      par[y] = r;
      pty[y] = py;
      y = nx;
      py = np;
    }
    return r;
  };
  const parity = (x: number) => {
    find(x);
    return x === par[x] ? 0 : pty[x];
  };
  for (let e = 0; e < g.ne; e++) {
    if (ed[e] === 0) continue;
    const [a0, b0] = g.edgeCells[e];
    const a = a0 < 0 ? g.nc : a0;
    const b = b0 < 0 ? g.nc : b0;
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) continue;
    const pa = parity(a);
    const pb = parity(b);
    par[ra] = rb;
    pty[ra] = pa ^ pb ^ (ed[e] === 1 ? 1 : 0);
  }
  return { find, parity };
}

/** 정해진 변을 따라 칸 a 에서 칸 b 로 가는 가장 짧은 사슬 (판 밖 = nc) */
function colorChain(g: Geo, ed: Int8Array, a: number, b: number): { chain: number[]; crossings: number } {
  const n = g.nc + 1;
  const prev = new Int32Array(n).fill(-2);
  const prevE = new Int32Array(n).fill(-1);
  prev[a] = -1;
  const q = [a];
  const nb = (x: number): [number, number][] => {
    if (x === g.nc) {
      const out: [number, number][] = [];
      for (let e = 0; e < g.ne; e++) {
        const [p, s] = g.edgeCells[e];
        if (p < 0 && ed[e]) out.push([s, e]);
        else if (s < 0 && ed[e]) out.push([p, e]);
      }
      return out;
    }
    return g.cellEdges[x].filter((e) => ed[e] !== 0).map((e) => {
      const [p, s] = g.edgeCells[e];
      const o = p === x ? s : p;
      return [o < 0 ? g.nc : o, e];
    });
  };
  while (q.length) {
    const x = q.shift()!;
    if (x === b) break;
    for (const [y, e] of nb(x)) {
      if (prev[y] !== -2) continue;
      prev[y] = x;
      prevE[y] = e;
      q.push(y);
    }
  }
  const chain: number[] = [];
  let crossings = 0;
  for (let x = b; x !== -1; x = prev[x]) {
    chain.push(x === g.nc ? -1 : x);
    if (prevE[x] >= 0 && ed[prevE[x]] === 1) crossings++;
    if (prev[x] === -2) break;
  }
  return { chain: chain.reverse(), crossings };
}

function findP3(ctx: Ctx, ed: Int8Array): Step | null {
  const { g, clues } = ctx;
  const uf = colorUF(g, ed);
  const node = (c: number) => (c < 0 ? g.nc : c);
  for (let e = 0; e < g.ne; e++) {
    if (ed[e] !== 0) continue;
    const [a0, b0] = g.edgeCells[e];
    const a = node(a0);
    const b = node(b0);
    if (uf.find(a) !== uf.find(b)) continue;
    const v: 1 | 2 = uf.parity(a) ^ uf.parity(b) ? 1 : 2;
    const { chain, crossings } = colorChain(g, ed, a, b);
    const viaOutside = chain.includes(-1);
    return mk(viaOutside ? 'sl-parity' : 'sl-inout', [[e, v]], { cells: chain.filter((c) => c >= 0), chain, crossings });
  }
  // 색칠과 숫자: 단서 칸의 네 이웃이 서로 같은/다른 색으로 묶여 있으면 경우를 따져 본다
  for (let x = 0; x < g.nc; x++) {
    const n = clues[x];
    if (n < 0) continue;
    const ce = g.cellEdges[x];
    const unk: number[] = [];
    let D = 0;
    for (let i = 0; i < 4; i++) {
      if (ed[ce[i]] === 1) D++;
      else if (ed[ce[i]] === 0) unk.push(i);
    }
    if (unk.length < 2) continue;
    const nbr = unk.map((i) => {
      const [p, s] = g.edgeCells[ce[i]];
      return node(p === x ? s : p);
    });
    // 같은 묶음끼리의 제약이 하나라도 있어야 의미가 있다
    let linked = false;
    for (let i = 0; i < nbr.length; i++) for (let j = i + 1; j < nbr.length; j++) if (uf.find(nbr[i]) === uf.find(nbr[j])) linked = true;
    if (!linked) continue;
    const agree = new Int8Array(unk.length).fill(-1);
    let any = false;
    const conflict = new Int8Array(unk.length);
    for (let m = 0; m < 1 << unk.length; m++) {
      let cnt = D;
      for (let i = 0; i < unk.length; i++) if (m & (1 << i)) cnt++;
      if (cnt !== n) continue;
      let ok = true;
      for (let i = 0; i < nbr.length && ok; i++) {
        for (let j = i + 1; j < nbr.length && ok; j++) {
          if (uf.find(nbr[i]) !== uf.find(nbr[j])) continue;
          const rel = ((m >> i) & 1) ^ ((m >> j) & 1);
          if (rel !== (uf.parity(nbr[i]) ^ uf.parity(nbr[j]))) ok = false;
        }
      }
      if (!ok) continue;
      any = true;
      for (let i = 0; i < unk.length; i++) {
        const bit = (m >> i) & 1;
        if (agree[i] === -1) agree[i] = bit;
        else if (agree[i] !== bit) conflict[i] = 1;
      }
    }
    if (!any) continue;
    const sets: [number, 1 | 2][] = [];
    for (let i = 0; i < unk.length; i++) if (!conflict[i]) sets.push([ce[unk[i]], agree[i] ? 1 : 2]);
    if (sets.length) {
      const cells = [x, ...nbr.filter((c) => c < g.nc)];
      return mk('sl-inout-clue', sets, { cells, clue: n, chain: nbr.map((c) => (c === g.nc ? -1 : c)) });
    }
  }
  return null;
}

/** 모순 검사 (사람 솔버 상태용) */
export function contradiction(ctx: Ctx, ed: Int8Array): Fail | null {
  const w = workFrom(ctx, ed);
  if (!w) return { kind: 'loop' };
  // 단서·꼭짓점 즉시 위반만 본다 (전파는 하지 않음)
  const { g, clues } = ctx;
  for (let x = 0; x < g.nc; x++) {
    const n = clues[x];
    if (n >= 0 && (w.linC[x] > n || w.linC[x] + w.unkC[x] < n)) return { kind: 'clue', cell: x };
  }
  for (let d = 0; d < g.nd; d++) if (w.deg[d] > 2 || (w.deg[d] === 1 && w.unkD[d] === 0)) return { kind: 'dot', dot: d };
  if (w.closed) {
    for (let x = 0; x < g.nc; x++) if (clues[x] >= 0 && w.linC[x] !== clues[x]) return { kind: 'loop' };
  }
  return null;
}

/** P1~P3 로만 끝까지 밀어 본다. 모순이면 Fail */
function deepTrial(ctx: Ctx, ed: Int8Array, e: number, v: 1 | 2): Fail | null {
  const t = ed.slice();
  t[e] = v;
  for (let guard = 0; guard < 2000; guard++) {
    const f = contradiction(ctx, t);
    if (f) return f;
    if (isClosed(ctx.g, t)) return null;
    const cn = countsOf(ctx.g, t);
    let steps = findP1(ctx, t, cn, true);
    if (!steps.length) {
      const s = findP2(ctx, t, cn) ?? findP3(ctx, t);
      steps = s ? [s] : [];
    }
    if (!steps.length) return null;
    for (const s of steps) for (const [x, val] of s.sets) {
      if (t[x] !== 0 && t[x] !== val) return { kind: 'dot', dot: ctx.g.edgeDots[x][0] };
      t[x] = val;
    }
  }
  return null;
}

function findP4(ctx: Ctx, ed: Int8Array, cn: Counts): Step | null {
  const { g, clues } = ctx;
  // 후보 순서: 경로 끝의 미정 변 → 단서 칸의 미정 변 → 나머지
  const seen = new Uint8Array(g.ne);
  const cand: number[] = [];
  const add = (e: number) => {
    if (ed[e] === 0 && !seen[e]) {
      seen[e] = 1;
      cand.push(e);
    }
  };
  for (let d = 0; d < g.nd; d++) if (cn.deg[d] === 1) for (const e of g.dotEdges[d]) add(e);
  for (let x = 0; x < g.nc; x++) if (clues[x] >= 0) for (const e of g.cellEdges[x]) add(e);
  for (let e = 0; e < g.ne; e++) add(e);
  for (const e of cand) {
    for (const v of [1, 2] as const) {
      const t = trial(ctx, ed, e, v);
      if (t.fail) return mk('sl-assume', [[e, v === 1 ? 2 : 1]], { assume: { e, v, fail: t.fail } });
    }
  }
  // 빠른 전파로 안 되면 P1~P3 전체로 (경로 끝 후보만)
  const near = cand.filter((e) => g.edgeDots[e].some((d) => cn.deg[d] === 1)).slice(0, 12);
  for (const e of near) {
    for (const v of [1, 2] as const) {
      const f = deepTrial(ctx, ed, e, v);
      if (f) return mk('sl-assume', [[e, v === 1 ? 2 : 1]], { assume: { e, v, fail: f } });
    }
  }
  return null;
}

/** 선이 하나의 닫힌 고리를 이루는가 */
export function isClosed(g: Geo, ed: Int8Array): boolean {
  let start = -1;
  let lines = 0;
  const deg = new Int8Array(g.nd);
  for (let e = 0; e < g.ne; e++) {
    if (ed[e] !== 1) continue;
    lines++;
    deg[g.edgeDots[e][0]]++;
    deg[g.edgeDots[e][1]]++;
  }
  if (!lines) return false;
  for (let d = 0; d < g.nd; d++) {
    if (deg[d] !== 0 && deg[d] !== 2) return false;
    if (deg[d] === 2 && start < 0) start = d;
  }
  // 한 바퀴 돌아 길이 확인
  let cur = start;
  let prev = -1;
  let len = 0;
  do {
    let next = -1;
    for (const e of g.dotEdges[cur]) if (e !== prev && ed[e] === 1) { next = e; break; }
    if (next < 0) return false;
    const [a, b] = g.edgeDots[next];
    cur = a === cur ? b : a;
    prev = next;
    len++;
  } while (cur !== start && len <= lines);
  return len === lines;
}

/** 현재 상태에서 가장 쉬운 다음 한 단계 */
export function nextStep(p: SlitherPuzzle, ed: Int8Array, maxLevel = 4): Step | null {
  const ctx = ctxOf(p);
  if (isClosed(ctx.g, ed)) return null;
  const cn = countsOf(ctx.g, ed);
  const s1 = findP1(ctx, ed, cn, false);
  if (s1.length) return s1[0];
  if (maxLevel >= 2) {
    const s = findP2(ctx, ed, cn);
    if (s) return s;
  }
  if (maxLevel >= 3) {
    const s = findP3(ctx, ed);
    if (s) return s;
  }
  if (maxLevel >= 4) return findP4(ctx, ed, cn);
  return null;
}

export interface SolveResult {
  solved: boolean;
  ed: Int8Array;
  counts: Partial<Record<TechId, number>>;
  maxLevel: number;
}

/** 사람 기법으로 처음부터 푼다 (P1 은 한 번에 모아서 적용 — 결과 등급은 한 단계씩과 같다) */
export function solveHuman(p: SlitherPuzzle, maxLevel = 4, start?: Int8Array): SolveResult {
  const ctx = ctxOf(p);
  const { g } = ctx;
  const ed = start ? start.slice() : new Int8Array(g.ne);
  const counts: Partial<Record<TechId, number>> = {};
  let used = 0;
  const apply = (s: Step) => {
    let changed = false;
    for (const [e, v] of s.sets) {
      if (ed[e] === 0) {
        ed[e] = v;
        changed = true;
      }
    }
    if (changed) {
      counts[s.tech] = (counts[s.tech] ?? 0) + 1;
      used = Math.max(used, TECH[s.tech].level);
    }
    return changed;
  };
  for (let guard = 0; guard < 5000; guard++) {
    if (isClosed(g, ed)) break;
    const cn = countsOf(g, ed);
    const p1 = findP1(ctx, ed, cn, true);
    if (p1.length) {
      let ch = false;
      for (const s of p1) ch = apply(s) || ch;
      if (ch) continue;
    }
    let s: Step | null = null;
    if (maxLevel >= 2) s = findP2(ctx, ed, cn);
    if (!s && maxLevel >= 3) s = findP3(ctx, ed);
    if (!s && maxLevel >= 4) s = findP4(ctx, ed, cn);
    if (!s || !apply(s)) break;
  }
  const solved = isClosed(g, ed) && !contradiction(ctx, ed);
  return { solved, ed, counts, maxLevel: used };
}
