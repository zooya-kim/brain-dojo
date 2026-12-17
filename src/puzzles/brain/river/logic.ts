/**
 * 강 건너기 엔진: 상태 = (오른쪽에 있는 것들의 비트마스크, 배 위치).
 * 한 번 건너기 = 배 쪽 강가에서 1~capacity 개를 골라 반대편으로. 노 젓는 이가 있어야 하고,
 * 무게 제한·떠나는 강가·배 위·도착한 강가의 안전(갈등 쌍, 수적 열세)을 모두 지켜야 한다.
 * 비용: boat = 1회, bridge = 함께 건넌 이들 중 가장 느린 시간. 최소 비용은 다익스트라.
 */
import { josa } from '../../../core/korean';
import type { RiverPuzzle, RiverState } from './types';

export const fullMask = (p: RiverPuzzle) => (1 << p.entities.length) - 1;
export const membersOf = (mask: number, n: number) => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (mask & (1 << i)) out.push(i);
  return out;
};
const maskOf = (who: readonly number[]) => who.reduce((m, i) => m | (1 << i), 0);
const popcount = (x: number) => {
  let c = 0;
  while (x) { x &= x - 1; c++; }
  return c;
};

export const bankName = (p: RiverPuzzle, side: 0 | 1) =>
  p.kind === 'bridge' ? (side ? '다리 건너편' : '다리 이쪽') : side ? '건너편 강가' : '이쪽 강가';
export const vesselOf = (p: RiverPuzzle) => (p.kind === 'bridge' ? '다리' : p.vessel ?? '배');
const NATIVE = ['', '하나', '둘', '셋', '넷', '다섯', '여섯'];
export const countWord = (n: number) => NATIVE[n] ?? String(n);

// ── 빠른 검사용으로 비트마스크로 바꿔 둔 규칙 ─────────────
interface Compiled {
  n: number;
  all: number;
  cap: number;
  rower: number;
  weight: number[];
  maxW: number;
  time: number[];
  conflicts: { pair: number; guards: number }[];
  weak: number;
  strong: number;
}
const compiled = new WeakMap<RiverPuzzle, Compiled>();
function compile(p: RiverPuzzle): Compiled {
  let c = compiled.get(p);
  if (c) return c;
  c = {
    n: p.entities.length,
    all: fullMask(p),
    cap: p.capacity,
    rower: maskOf(p.entities.map((e, i) => (e.rower ? i : -1)).filter((i) => i >= 0)),
    weight: p.entities.map((e) => e.weight ?? 0),
    maxW: p.maxWeight ?? Infinity,
    time: p.entities.map((e) => e.time ?? 1),
    conflicts: (p.conflicts ?? []).map((x) => ({ pair: (1 << x.a) | (1 << x.b), guards: maskOf(x.guards) })),
    weak: p.outnumber ? maskOf(p.outnumber.weak) : 0,
    strong: p.outnumber ? maskOf(p.outnumber.strong) : 0,
  };
  compiled.set(p, c);
  return c;
}

function safe(c: Compiled, mask: number): boolean {
  for (const x of c.conflicts) if ((mask & x.pair) === x.pair && !(mask & x.guards)) return false;
  if (c.weak) {
    const w = popcount(mask & c.weak);
    if (w > 0 && popcount(mask & c.strong) > w) return false;
  }
  return true;
}

function legal(c: Compiled, right: number, side: number, sub: number): boolean {
  if (!sub || popcount(sub) > c.cap || !(sub & c.rower)) return false;
  if (c.maxW !== Infinity) {
    let w = 0;
    for (let i = 0; i < c.n; i++) if (sub & (1 << i)) w += c.weight[i];
    if (w > c.maxW) return false;
  }
  const left = c.all & ~right;
  const here = (side ? right : left) & ~sub;
  const there = (side ? left : right) | sub;
  return safe(c, here) && safe(c, sub) && safe(c, there);
}

function cost(c: Compiled, isBridge: boolean, sub: number): number {
  if (!isBridge) return 1;
  let t = 0;
  for (let i = 0; i < c.n; i++) if (sub & (1 << i) && c.time[i] > t) t = c.time[i];
  return t;
}

/** 무리 안의 안전 문제를 한국어로. 없으면 null */
export function groupProblem(p: RiverPuzzle, mask: number): string | null {
  if (!mask) return null;
  const has = (i: number) => (mask & (1 << i)) !== 0;
  for (const c of p.conflicts ?? []) {
    if (has(c.a) && has(c.b) && !c.guards.some(has)) {
      const A = p.entities[c.a].name, B = p.entities[c.b].name;
      const who = c.guards.length === 1 ? p.entities[c.guards[0]].name : '지켜 줄 이';
      return `${josa(A, '과', '와')} ${josa(B, '이', '가')} ${who} 없이 함께 있게 돼요`;
    }
  }
  const o = p.outnumber;
  if (o) {
    const w = o.weak.filter(has).length, s = o.strong.filter(has).length;
    if (w > 0 && s > w) return `${josa(`${o.strongName}(${s})`, '이', '가')} ${o.weakName}(${w})보다 많아져요`;
  }
  return null;
}

/** 이 무리가 지금 건널 수 있는가. 안 되면 한국어 이유 */
export function crossProblem(p: RiverPuzzle, right: number, side: 0 | 1, who: readonly number[]): string | null {
  const n = p.entities.length;
  const bridge = p.kind === 'bridge';
  const v = vesselOf(p);
  if (!who.length) return `${bridge ? '다리 위에' : `${v}에`} 아무도 없어요. 건널 이를 먼저 고르세요.`;
  if (new Set(who).size !== who.length) return '같은 이를 두 번 고를 수 없어요.';
  for (const i of who) {
    if (!Number.isInteger(i) || i < 0 || i >= n) return '알 수 없는 대상이에요.';
    if (((right >> i) & 1) !== side) return `${josa(p.entities[i].name, '은', '는')} ${bridge ? '손전등' : v} 반대쪽에 있어요.`;
  }
  if (who.length > p.capacity) return `${bridge ? '다리는' : `${v}에는`} 한 번에 ${countWord(p.capacity)}까지만 ${bridge ? '건널' : '탈'} 수 있어요.`;
  if (!who.some((i) => p.entities[i].rower)) {
    if (bridge) return '손전등을 들 사람이 함께 가야 해요.';
    const rowers = p.entities.filter((e) => e.rower).map((e) => e.name);
    return rowers.length <= 3 ? `노는 ${rowers.join('·')}만 저을 수 있어요.` : '노를 저을 수 있는 이가 함께 타야 해요.';
  }
  if (p.maxWeight !== undefined) {
    const w = who.reduce((a, i) => a + (p.entities[i].weight ?? 0), 0);
    if (w > p.maxWeight) return `모두 ${w}kg이라 ${josa(v, '이', '가')} 견디는 ${p.maxWeight}kg을 넘어요.`;
  }
  const m = maskOf(who);
  const all = fullMask(p);
  const here = (side ? right : all & ~right) & ~m;
  const there = (side ? all & ~right : right) | m;
  const prob1 = groupProblem(p, here);
  if (prob1) return `떠나고 나면 ${bankName(p, side)}에서 ${prob1}.`;
  const prob2 = groupProblem(p, m);
  if (prob2) return `${v} 위에서 ${prob2}.`;
  const prob3 = groupProblem(p, there);
  if (prob3) return `도착하면 ${bankName(p, side === 0 ? 1 : 0)}에서 ${prob3}.`;
  return null;
}

export const crossCost = (p: RiverPuzzle, who: readonly number[]) => cost(compile(p), p.kind === 'bridge', maskOf(who));

/** 무리를 건너보낸 뒤 상태 (검사 없음) */
export const crossed = (right: number, who: readonly number[]) => right ^ maskOf(who);

export interface Plan {
  cost: number;
  plan: number[][];
}

/** (right, side) 에서 모두 건너편으로 가는 최소 비용 계획. 불가능하면 null. 같은 비용이면 작은 부분집합 우선(결정적) */
export function solveFrom(p: RiverPuzzle, right: number, side: 0 | 1): Plan | null {
  const c = compile(p);
  const bridge = p.kind === 'bridge';
  const S = 1 << (c.n + 1);
  const dist = new Float64Array(S).fill(Infinity);
  const prev = new Int32Array(S).fill(-1);
  const via = new Int32Array(S);
  const done = new Uint8Array(S);
  const start = (right << 1) | side;
  dist[start] = 0;
  // 이진 힙 (거리, 상태)
  const heap: [number, number][] = [[0, start]];
  const less = (a: [number, number], b: [number, number]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const push = (x: [number, number]) => {
    heap.push(x);
    let i = heap.length - 1;
    while (i > 0) {
      const q = (i - 1) >> 1;
      if (!less(heap[i], heap[q])) break;
      [heap[i], heap[q]] = [heap[q], heap[i]];
      i = q;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && less(heap[l], heap[m])) m = l;
        if (r < heap.length && less(heap[r], heap[m])) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (done[u]) continue;
    done[u] = 1;
    const r = u >> 1, s = u & 1;
    if (r === c.all) {
      const plan: number[][] = [];
      for (let x = u; x !== start; x = prev[x]) plan.push(membersOf(via[x], c.n));
      return { cost: d, plan: plan.reverse() };
    }
    const avail = s ? r : c.all & ~r;
    // avail 의 부분집합을 작은 수부터
    const subs: number[] = [];
    for (let sub = avail; sub; sub = (sub - 1) & avail) subs.push(sub);
    for (let k = subs.length - 1; k >= 0; k--) {
      const sub = subs[k];
      if (!legal(c, r, s, sub)) continue;
      const v = ((r ^ sub) << 1) | (s ^ 1);
      const nd = d + cost(c, bridge, sub);
      if (nd < dist[v]) { dist[v] = nd; prev[v] = u; via[v] = sub; push([nd, v]); }
    }
  }
  return null;
}

export const optimum = (p: RiverPuzzle) => solveFrom(p, 0, 0);

/** 계획을 처음부터 실행. 규칙 위반이면 null */
export function replay(p: RiverPuzzle, plan: readonly (readonly number[])[]): { right: number; side: 0 | 1; cost: number } | null {
  let right = 0;
  let side: 0 | 1 = 0;
  let total = 0;
  for (const who of plan) {
    if (!Array.isArray(who) || crossProblem(p, right, side, who)) return null;
    right = crossed(right, who);
    side = side ? 0 : 1;
    total += crossCost(p, who);
  }
  return { right, side, cost: total };
}

export const isDone = (p: RiverPuzzle, st: Pick<RiverState, 'right'>) => st.right === fullMask(p);

/** 제약 종류 (등급용): conflict / outnumber / weight / time */
export function constraintKinds(p: RiverPuzzle): string[] {
  const k: string[] = [];
  if (p.conflicts?.length) k.push('conflict');
  if (p.outnumber) k.push('outnumber');
  if (p.maxWeight !== undefined) k.push('weight');
  if (p.kind === 'bridge') k.push('time');
  return k;
}

/** 한 가지 제약을 뺀 문제 (그 제약이 정말 필요한지 확인용) */
export function without(p: RiverPuzzle, kind: string): RiverPuzzle {
  const q: RiverPuzzle = { ...p };
  if (kind === 'conflict') delete q.conflicts;
  if (kind === 'outnumber') delete q.outnumber;
  if (kind === 'weight') delete q.maxWeight;
  return q;
}

export const groupText = (p: RiverPuzzle, who: readonly number[]) => who.map((i) => p.entities[i].name).join('·');

/** 계획을 사람이 읽는 줄 목록으로 */
export function planLines(p: RiverPuzzle, plan: readonly (readonly number[])[]): string[] {
  let side: 0 | 1 = 0;
  return plan.map((who, k) => {
    const dir = side === 0 ? '→' : '←';
    side = side ? 0 : 1;
    const t = p.kind === 'bridge' ? ` (${crossCost(p, who)}분)` : '';
    return `${k + 1}. ${groupText(p, who)} ${dir}${t}`;
  });
}
