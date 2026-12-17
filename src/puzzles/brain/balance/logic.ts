/**
 * 저울·동전 논리.
 *
 * "지금까지 알게 된 것" = 아직 가능한 가설(가짜가 누구이고 무거운지 가벼운지)의 집합.
 *  - 가짜 1개: 동전마다 가능한 방향의 비트(1 = 무거울 수 있음, 2 = 가벼울 수 있음). 가설 집합은 늘 이런 곱 꼴이라
 *    풀이 가능성은 동전 종류별 개수 (U 둘 다 가능, H 무거울 수만, L 가벼울 수만, G 진짜 확정) 로 줄여 메모 탐색한다.
 *  - 가짜 2개(둘 다 같은 만큼 무거움): 가능한 쌍의 비트마스크로 직접 탐색한다 (n ≤ 8 → 쌍 ≤ 28).
 *
 * 저울은 심술궂은 상대(결정적): 결과가 여러 가지일 수 있으면, 남은 횟수로 가릴 수 없게 되는 결과를 먼저,
 * 그다음 남는 경우가 가장 많은 결과를 고른다 (같으면 평형 → 왼쪽 무거움 → 오른쪽 무거움 순).
 * 그래서 운이 아니라 "어떤 결과에도 남은 횟수로 가릴 수 있는" 저울질만이 제한 안에 답을 확정한다.
 */
import type { BalanceAnswer, BalancePuzzle, Outcome, Pans, Weighing } from './types';

export type Know =
  | { kind: 'single'; masks: number[] }
  | { kind: 'pair'; set: number };

export const OUTCOMES: Outcome[] = ['E', 'L', 'R'];
const pow3 = (k: number) => 3 ** k;
const popcount = (x: number) => {
  let c = 0;
  while (x) { x &= x - 1; c++; }
  return c;
};

export const total = (p: BalancePuzzle) => p.n + p.refs;
export const coinLabel = (p: BalancePuzzle, i: number) => (i < p.n ? `${i + 1}` : p.refs > 1 ? `기준${i - p.n + 1}` : '기준');

const pairCache = new Map<number, [number, number][]>();
export function pairsOf(n: number): [number, number][] {
  let ps = pairCache.get(n);
  if (!ps) {
    ps = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) ps.push([i, j]);
    pairCache.set(n, ps);
  }
  return ps;
}

export function initKnow(p: BalancePuzzle): Know {
  if (p.fakes === 2) return { kind: 'pair', set: 2 ** pairsOf(p.n).length - 1 };
  const m = p.fake === 'heavy' ? 1 : p.fake === 'light' ? 2 : 3;
  return { kind: 'single', masks: Array.from({ length: total(p) }, (_, i) => (i < p.n ? m : 0)) };
}

/** 답을 가리는 기준으로 센 "남은 경우" 수 */
export function classCount(p: BalancePuzzle, k: Know): number {
  if (k.kind === 'pair') return popcount(k.set);
  const dirMatters = p.fake === 'unknown' && p.needDirection;
  let c = 0;
  for (const m of k.masks) c += dirMatters ? popcount(m) : m ? 1 : 0;
  return c;
}

const sideArr = (p: BalancePuzzle, pans: Pans) => {
  const s = new Int8Array(total(p));
  for (const i of pans.left) s[i] = 1;
  for (const i of pans.right) s[i] = -1;
  return s;
};

/** 저울질 결과별로 남는 가설 */
export function split(p: BalancePuzzle, k: Know, pans: Pans): Record<Outcome, Know> {
  const s = sideArr(p, pans);
  if (k.kind === 'single') {
    const E: number[] = [], L: number[] = [], R: number[] = [];
    k.masks.forEach((m, i) => {
      if (s[i] === 0) { E.push(m); L.push(0); R.push(0); }
      else if (s[i] === 1) { E.push(0); L.push(m & 1); R.push(m & 2); }
      else { E.push(0); L.push(m & 2); R.push(m & 1); }
    });
    return { E: { kind: 'single', masks: E }, L: { kind: 'single', masks: L }, R: { kind: 'single', masks: R } };
  }
  const ps = pairsOf(p.n);
  let E = 0, L = 0, R = 0;
  for (let b = 0; b < ps.length; b++) {
    if (!(k.set & (1 << b))) continue;
    const d = s[ps[b][0]] + s[ps[b][1]];
    if (d > 0) L |= 1 << b; else if (d < 0) R |= 1 << b; else E |= 1 << b;
  }
  return { E: { kind: 'pair', set: E }, L: { kind: 'pair', set: L }, R: { kind: 'pair', set: R } };
}

/** 확정됐으면 답, 아니면 null */
export function determined(p: BalancePuzzle, k: Know): BalanceAnswer | null {
  if (classCount(p, k) !== 1) return null;
  if (k.kind === 'pair') {
    const b = Math.log2(k.set & -k.set);
    return { coins: [...pairsOf(p.n)[b]] };
  }
  const i = k.masks.findIndex((m) => m !== 0);
  const m = k.masks[i];
  if (m === 3) return { coins: [i] };
  return { coins: [i], dir: m === 1 ? 'heavy' : 'light' };
}

export function answerMatches(p: BalancePuzzle, k: Know, ans: BalanceAnswer): boolean {
  const d = determined(p, k);
  if (!d) return false;
  const a = [...ans.coins].sort((x, y) => x - y);
  if (a.length !== d.coins.length || a.some((c, i) => c !== d.coins[i])) return false;
  if (p.fakes === 1 && p.fake === 'unknown' && p.needDirection) return ans.dir === d.dir;
  return true;
}

// ── 가짜 1개: 종류별 개수로 줄인 미니맥스 ─────────────────
interface ClassMove { u1: number; u2: number; h1: number; h2: number; l1: number; l2: number; g1: number; g2: number }
const memoC = new Map<string, ClassMove | null | true>();

function solveClasses(u: number, h: number, l: number, g: number, k: number, dirMatters: boolean): ClassMove | null | true {
  const classes = dirMatters ? 2 * u + h + l : u + h + l;
  if (classes <= 1) return true;
  if (k === 0 || classes > pow3(k)) return null;
  g = Math.min(g, u + h + l);
  const key = `${u},${h},${l},${g},${k},${dirMatters ? 1 : 0}`;
  const hit = memoC.get(key);
  if (hit !== undefined) return hit;
  const B = pow3(k - 1);
  const cnt = (uu: number, hh: number, ll: number) => (dirMatters ? 2 * uu + hh + ll : uu + hh + ll);
  // 1단계: 개수 한도만 보고 후보를 모은 뒤, 가장 고르게 나누는 것부터 (힌트·해설이 자연스러운 수를 고르도록)
  const cands: { mv: ClassMove; worst: number; size: number; ue: number; he: number; le: number; gE: number; gL: number; gR: number }[] = [];
  for (let u1 = 0; u1 <= u; u1++) {
    for (let u2 = 0; u2 <= u - u1 && u2 <= u1; u2++) {
      for (let h1 = 0; h1 <= h; h1++) {
        for (let h2 = 0; h2 <= h - h1; h2++) {
          if (u1 === u2 && h2 > h1) break;
          for (let l1 = 0; l1 <= l; l1++) {
            // 왼쪽 무거움: U1 → H, U2 → L, H1, L2 그대로 (나머지는 진짜)
            for (let l2 = 0; l2 <= l - l1; l2++) {
              if (u1 === u2 && h1 === h2 && l2 > l1) break;
              const left = u1 + h1 + l1, right = u2 + h2 + l2;
              if (left + right === 0) continue;
              const diff = left - right;
              if (Math.abs(diff) > g) continue;
              const cL = u1 + h1 + u2 + l2; // 결과 L 에서 남는 동전(모두 방향 확정)
              const cR = u2 + h2 + u1 + l1;
              if (cL > B || cR > B) continue;
              const ue = u - u1 - u2, he = h - h1 - h2, le = l - l1 - l2;
              const cE = cnt(ue, he, le);
              if (cE > B) continue;
              const all = u + h + l + g;
              cands.push({
                mv: { u1, u2, h1, h2, l1, l2, g1: diff < 0 ? -diff : 0, g2: diff > 0 ? diff : 0 },
                worst: Math.max(cE, cL, cR), size: left + right + Math.abs(diff),
                ue, he, le, gE: g + left + right, gL: all - cL, gR: all - cR,
              });
            }
          }
        }
      }
    }
  }
  cands.sort((a, b) => a.worst - b.worst || a.size - b.size);
  let found: ClassMove | null = null;
  for (const c of cands) {
    const { u1, u2, h1, h2, l1, l2 } = c.mv;
    if (!solveClasses(c.ue, c.he, c.le, c.gE, k - 1, dirMatters)) continue;
    if (!solveClasses(0, u1 + h1, u2 + l2, c.gL, k - 1, dirMatters)) continue;
    if (!solveClasses(0, u2 + h2, u1 + l1, c.gR, k - 1, dirMatters)) continue;
    found = c.mv;
    break;
  }
  memoC.set(key, found);
  return found;
}

function classesOf(k: Extract<Know, { kind: 'single' }>) {
  const U: number[] = [], H: number[] = [], L: number[] = [], G: number[] = [];
  k.masks.forEach((m, i) => (m === 3 ? U : m === 1 ? H : m === 2 ? L : G).push(i));
  return { U, H, L, G };
}

// ── 가짜 2개: 쌍 집합 직접 탐색 ─────────────────
const memoP = new Map<string, Pans | null | true>();

function solvePairs(p: BalancePuzzle, set: number, k: number): Pans | null | true {
  const c = popcount(set);
  if (c <= 1) return true;
  if (k === 0 || c > pow3(k)) return null;
  const key = `${p.n},${p.refs},${set},${k}`;
  const hit = memoP.get(key);
  if (hit !== undefined) return hit;
  const ps = pairsOf(p.n);
  const bits: number[] = [];
  let union = 0;
  for (let b = 0; b < ps.length; b++) if (set & (1 << b)) { bits.push(b); union |= (1 << ps[b][0]) | (1 << ps[b][1]); }
  const cand: number[] = [];
  const genuine: number[] = [];
  for (let i = p.n; i < total(p); i++) genuine.push(i);
  for (let i = 0; i < p.n; i++) (union & (1 << i) ? cand : genuine).push(i);
  const B = pow3(k - 1);
  const side = new Int8Array(p.n);
  const m = cand.length;
  const combos = pow3(m);
  const cands: { E: number; L: number; R: number; worst: number; size: number; pans: Pans }[] = [];
  for (let code = 1; code < combos; code++) {
    let x = code, a = 0, bR = 0, firstSide = 0;
    for (let q = 0; q < m; q++) {
      const t = x % 3; x = Math.floor(x / 3);
      const sv = t === 0 ? 0 : t === 1 ? 1 : -1;
      side[cand[q]] = sv;
      if (sv === 1) a++; else if (sv === -1) bR++;
      if (!firstSide && sv) firstSide = sv;
    }
    if (firstSide !== 1) continue; // 좌우 대칭 하나만
    if (Math.abs(a - bR) > genuine.length) continue;
    let E = 0, L = 0, R = 0, cE = 0, cL = 0, cR = 0, bad = false;
    for (const b of bits) {
      const d = side[ps[b][0]] + side[ps[b][1]];
      if (d > 0) { L |= 1 << b; if (++cL > B) { bad = true; break; } }
      else if (d < 0) { R |= 1 << b; if (++cR > B) { bad = true; break; } }
      else { E |= 1 << b; if (++cE > B) { bad = true; break; } }
    }
    if (bad) continue;
    const left = cand.filter((i) => side[i] === 1);
    const right = cand.filter((i) => side[i] === -1);
    const pad = genuine.slice(0, Math.abs(a - bR));
    if (a < bR) left.push(...pad); else right.push(...pad);
    cands.push({ E, L, R, worst: Math.max(cE, cL, cR), size: left.length + right.length, pans: { left: left.sort((x, y) => x - y), right: right.sort((x, y) => x - y) } });
  }
  cands.sort((x, y) => x.worst - y.worst || x.size - y.size);
  let found: Pans | null = null;
  for (const c of cands) {
    if (!solvePairs(p, c.E, k - 1) || !solvePairs(p, c.L, k - 1) || !solvePairs(p, c.R, k - 1)) continue;
    found = c.pans;
    break;
  }
  memoP.set(key, found);
  return found;
}

// ── 공통 질의 ─────────────────────────────
/** 남은 k번 안에 어떤 결과가 나와도 답을 확정할 수 있는가 */
export function solvable(p: BalancePuzzle, k: Know, n: number): boolean {
  if (n < 0) return false;
  if (k.kind === 'pair') return !!solvePairs(p, k.set, n);
  const { U, H, L, G } = classesOf(k);
  return !!solveClasses(U.length, H.length, L.length, G.length, n, p.fake === 'unknown' && p.needDirection);
}

/** 남은 k번으로 가릴 수 있게 해 주는 다음 저울질 (이미 확정이거나 불가능하면 null) */
export function bestWeighing(p: BalancePuzzle, k: Know, n: number): Pans | null {
  if (k.kind === 'pair') {
    const r = solvePairs(p, k.set, n);
    return r && r !== true ? r : null;
  }
  const { U, H, L, G } = classesOf(k);
  const r = solveClasses(U.length, H.length, L.length, G.length, n, p.fake === 'unknown' && p.needDirection);
  if (!r || r === true) return null;
  // 개수 → 실제 동전 (기준 동전 먼저, 번호 작은 것부터)
  const gs = [...G.filter((i) => i >= p.n), ...G.filter((i) => i < p.n)];
  const left = [...U.slice(0, r.u1), ...H.slice(0, r.h1), ...L.slice(0, r.l1), ...gs.slice(0, r.g1)];
  const right = [...U.slice(r.u1, r.u1 + r.u2), ...H.slice(r.h1, r.h1 + r.h2), ...L.slice(r.l1, r.l1 + r.l2), ...gs.slice(r.g1, r.g1 + r.g2)];
  return { left: left.sort((a, b) => a - b), right: right.sort((a, b) => a - b) };
}

/** 처음부터 가려내는 데 필요한 최소 저울질 횟수 (max 까지 없으면 null) */
export function minWeighings(p: BalancePuzzle, max = 6): number | null {
  const k0 = initKnow(p);
  for (let n = 0; n <= max; n++) if (solvable(p, k0, n)) return n;
  return null;
}

/** 심술궂은 저울의 결정. kAfter = 이 저울질 뒤 남는 횟수 */
export function adversary(p: BalancePuzzle, k: Know, pans: Pans, kAfter: number): Outcome {
  const parts = split(p, k, pans);
  const live = OUTCOMES.filter((o) => classCount(p, parts[o]) > 0);
  const bad = live.filter((o) => !solvable(p, parts[o], kAfter));
  const pool = bad.length ? bad : live;
  let best = pool[0];
  for (const o of pool) if (classCount(p, parts[o]) > classCount(p, parts[best])) best = o;
  return best;
}

export function validPans(p: BalancePuzzle, pans: Pans): boolean {
  const all = [...pans.left, ...pans.right];
  if (!pans.left.length || pans.left.length !== pans.right.length) return false;
  if (new Set(all).size !== all.length) return false;
  return all.every((i) => Number.isInteger(i) && i >= 0 && i < total(p));
}

/** 저울질 목록을 처음부터 다시 (결과는 심술궂은 저울이 정한다) */
export function replayPans(p: BalancePuzzle, plan: readonly Pans[]): { know: Know; history: Weighing[] } | null {
  let know = initKnow(p);
  const history: Weighing[] = [];
  for (let t = 0; t < plan.length; t++) {
    const pans = plan[t];
    if (!validPans(p, pans) || t >= p.weighings) return null;
    const result = adversary(p, know, pans, p.weighings - t - 1);
    know = split(p, know, pans)[result];
    history.push({ left: [...pans.left], right: [...pans.right], result });
  }
  return { know, history };
}

export function knowFromHistory(p: BalancePuzzle, history: readonly Weighing[]): Know {
  let know = initKnow(p);
  for (const w of history) know = split(p, know, w)[w.result];
  return know;
}

/** 최적으로 두었을 때의 저울질 순서와 답 */
export function optimalPlay(p: BalancePuzzle): { plan: Pans[]; answer: BalanceAnswer } | null {
  let know = initKnow(p);
  const plan: Pans[] = [];
  for (let t = 0; t <= p.weighings; t++) {
    const d = determined(p, know);
    if (d) return { plan, answer: d };
    if (t === p.weighings) return null;
    const w = bestWeighing(p, know, p.weighings - t);
    if (!w) return null;
    const r = adversary(p, know, w, p.weighings - t - 1);
    know = split(p, know, w)[r];
    plan.push(w);
  }
  return null;
}

/** 가설 요약 (힌트·해설용): 후보 동전, 무거울 수 있는 것, 가벼울 수 있는 것 */
export function candidates(p: BalancePuzzle, k: Know): { all: number[]; heavy: number[]; light: number[] } {
  if (k.kind === 'pair') {
    const ps = pairsOf(p.n);
    const s = new Set<number>();
    ps.forEach(([a, b], i) => { if (k.set & (1 << i)) { s.add(a); s.add(b); } });
    const all = [...s].sort((a, b) => a - b);
    return { all, heavy: all, light: [] };
  }
  const all: number[] = [], heavy: number[] = [], light: number[] = [];
  k.masks.forEach((m, i) => {
    if (m) all.push(i);
    if (m & 1) heavy.push(i);
    if (m & 2) light.push(i);
  });
  return { all, heavy, light };
}

export const outcomeText = (o: Outcome) => (o === 'L' ? '왼쪽이 무거움' : o === 'R' ? '오른쪽이 무거움' : '평형');
