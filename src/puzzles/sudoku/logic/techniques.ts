/**
 * 사람이 쓰는 스도쿠 기법만 구현한 논리 솔버의 기법들.
 * 각 기법은 현재 후보 상태에서 "한 단계"를 찾아 Step 으로 돌려준다 (없으면 null).
 * 변형(대각선·짝홀·킬러)은 상태의 geo(단위·이웃·케이지)로 반영한다. geo 가 없으면 클래식.
 */
import {
  ALL, bit, boxOf, CLASSIC, colOf, digitsOf, type Geo, popcount, rowOf,
} from '../grid';
import { COMBO } from '../validator';

export type TechId =
  | 'full-house' | 'hidden-single' | 'naked-single'
  | 'pointing' | 'box-line' | 'naked-pair' | 'hidden-pair'
  | 'naked-triple' | 'hidden-triple' | 'x-wing'
  | 'swordfish' | 'xy-wing' | 'remote-pair' | 'x-chain'
  | 'cage-combo' | 'innie-outie';

export interface Elim { cell: number; digit: number }

/** 킬러 기법 설명용 정보 */
export interface CageInfo {
  /** last = 케이지의 마지막 칸, restrict = 조합으로 후보 제한, required = 케이지에 꼭 들어가는 숫자 */
  kind: 'last' | 'restrict' | 'required' | 'innie' | 'outie';
  /** 케이지(또는 45 규칙으로 묶인 칸)의 전체 칸 */
  cells: number[];
  /** 아직 빈 칸 */
  open: number[];
  /** 케이지 전체 합 */
  total: number;
  /** 빈 칸들의 합 */
  rest: number;
  /** 가능한 숫자 조합 (각 조합은 오름차순) */
  combos: number[][];
  /** required: 꼭 들어가는 숫자와 그 숫자가 올 수 있는 칸 */
  digit?: number;
  holders?: number[];
  /** 45 규칙: 영역 이름·영역 합·안에 완전히 든 케이지 합·걸친 케이지 합 */
  region?: string;
  regionCells?: number[];
  regionSum?: number;
  insideSum?: number;
  partialSum?: number;
  partialCells?: number[];
}

export interface Step {
  tech: TechId;
  place?: { cell: number; digit: number };
  elim?: Elim[];
  /** 봐야 할 영역 (단위 번호) */
  units: number[];
  /** 기법을 이루는 칸 */
  pattern: number[];
  digits: number[];
  /** 기법별 추가 정보 (XY-윙 중심 칸, 체인 경로, 케이지 등) */
  info?: { pivot?: number; pincers?: number[]; chain?: number[]; base?: number[]; cover?: number[]; cage?: CageInfo };
}

export interface LState {
  values: number[];
  cands: number[];
  /** 변형 구조 (없으면 클래식) */
  geo?: Geo;
}

const G = (s: LState) => s.geo ?? CLASSIC;

export function basicCandidates(values: number[], geo: Geo = CLASSIC): number[] {
  const cands = new Array(81).fill(0);
  for (let c = 0; c < 81; c++) {
    if (values[c]) continue;
    let used = 0;
    for (const p of geo.peers[c]) if (values[p]) used |= bit(values[p]);
    cands[c] = ALL & ~used & geo.allowed[c];
  }
  return cands;
}

export function createState(values: number[], geo?: Geo): LState {
  return geo && geo !== CLASSIC
    ? { values: values.slice(), cands: basicCandidates(values, geo), geo }
    : { values: values.slice(), cands: basicCandidates(values) };
}

export function applyStep(s: LState, step: Step): void {
  const g = G(s);
  if (step.place) {
    const { cell, digit } = step.place;
    s.values[cell] = digit;
    s.cands[cell] = 0;
    for (const p of g.peers[cell]) s.cands[p] &= ~bit(digit);
  }
  if (step.elim) for (const e of step.elim) s.cands[e.cell] &= ~bit(e.digit);
}

// ── 도우미 ─────────────────────────────────────
function combos<T>(arr: T[], k: number): T[][] {
  const out: T[][] = [];
  const cur: T[] = [];
  const rec = (start: number) => {
    if (cur.length === k) {
      out.push(cur.slice());
      return;
    }
    for (let i = start; i <= arr.length - (k - cur.length); i++) {
      cur.push(arr[i]);
      rec(i + 1);
      cur.pop();
    }
  };
  rec(0);
  return out;
}

const placedIn = (s: LState, g: Geo, u: number, d: number) => g.units[u].some((c) => s.values[c] === d);
const positions = (s: LState, g: Geo, u: number, d: number) => g.units[u].filter((c) => !s.values[c] && s.cands[c] & bit(d));
const seesIn = (g: Geo, a: number, b: number) => a !== b && g.peerSet[a][b] === 1;

// ── T1 ────────────────────────────────────────
export function fullHouse(s: LState): Step | null {
  const g = G(s);
  for (const u of g.boxFirst) {
    const empty = g.units[u].filter((c) => !s.values[c]);
    if (empty.length !== 1) continue;
    let used = 0;
    for (const c of g.units[u]) if (s.values[c]) used |= bit(s.values[c]);
    const d = digitsOf(ALL & ~used)[0];
    if (!d || !(s.cands[empty[0]] & bit(d))) continue;
    return { tech: 'full-house', place: { cell: empty[0], digit: d }, units: [u], pattern: empty, digits: [d] };
  }
  return null;
}

export function hiddenSingle(s: LState): Step | null {
  const g = G(s);
  for (const u of g.boxFirst) {
    for (let d = 1; d <= 9; d++) {
      if (placedIn(s, g, u, d)) continue;
      const pos = positions(s, g, u, d);
      if (pos.length === 1) {
        return { tech: 'hidden-single', place: { cell: pos[0], digit: d }, units: [u], pattern: pos, digits: [d] };
      }
    }
  }
  return null;
}

export function nakedSingle(s: LState): Step | null {
  const g = G(s);
  for (let c = 0; c < 81; c++) {
    if (!s.values[c] && popcount(s.cands[c]) === 1) {
      const d = digitsOf(s.cands[c])[0];
      return { tech: 'naked-single', place: { cell: c, digit: d }, units: g.cellUnits[c], pattern: [c], digits: [d] };
    }
  }
  return null;
}

// ── T2 ────────────────────────────────────────
export function pointing(s: LState): Step | null {
  const g = G(s);
  for (let b = 18; b < 27; b++) {
    for (let d = 1; d <= 9; d++) {
      const pos = positions(s, g, b, d);
      if (pos.length < 2) continue;
      const lines = [rowOf(pos[0]), 9 + colOf(pos[0]), ...g.lines.filter((l) => g.units[l].includes(pos[0]))];
      for (const line of lines) {
        const inLine = pos.every((c) => g.units[line].includes(c));
        if (!inLine) continue;
        const elim = g.units[line]
          .filter((c) => boxOf(c) !== b - 18 && !s.values[c] && s.cands[c] & bit(d))
          .map((cell) => ({ cell, digit: d }));
        if (elim.length) return { tech: 'pointing', elim, units: [b, line], pattern: pos, digits: [d] };
      }
    }
  }
  return null;
}

export function boxLine(s: LState): Step | null {
  const g = G(s);
  const lines = g.lines.length ? [...Array.from({ length: 18 }, (_, i) => i), ...g.lines] : LINES18;
  for (const u of lines) {
    for (let d = 1; d <= 9; d++) {
      const pos = positions(s, g, u, d);
      if (pos.length < 2) continue;
      const b = boxOf(pos[0]);
      if (!pos.every((c) => boxOf(c) === b)) continue;
      const elim = g.units[18 + b]
        .filter((c) => !g.units[u].includes(c) && !s.values[c] && s.cands[c] & bit(d))
        .map((cell) => ({ cell, digit: d }));
      if (elim.length) return { tech: 'box-line', elim, units: [u, 18 + b], pattern: pos, digits: [d] };
    }
  }
  return null;
}
const LINES18 = Array.from({ length: 18 }, (_, i) => i);

function nakedSubset(s: LState, k: number, tech: TechId): Step | null {
  const g = G(s);
  for (const u of g.boxFirst) {
    const cells = g.units[u].filter((c) => !s.values[c] && popcount(s.cands[c]) >= 2 && popcount(s.cands[c]) <= k);
    if (cells.length < k) continue;
    for (const combo of combos(cells, k)) {
      const union = combo.reduce((m, c) => m | s.cands[c], 0);
      if (popcount(union) !== k) continue;
      const elim: Elim[] = [];
      for (const c of g.units[u]) {
        if (s.values[c] || combo.includes(c)) continue;
        for (const d of digitsOf(s.cands[c] & union)) elim.push({ cell: c, digit: d });
      }
      if (elim.length) return { tech, elim, units: [u], pattern: combo, digits: digitsOf(union) };
    }
  }
  return null;
}

function hiddenSubset(s: LState, k: number, tech: TechId): Step | null {
  const g = G(s);
  for (const u of g.boxFirst) {
    const ds: number[] = [];
    const posOf: Record<number, number[]> = {};
    for (let d = 1; d <= 9; d++) {
      if (placedIn(s, g, u, d)) continue;
      const pos = positions(s, g, u, d);
      if (pos.length >= 2 && pos.length <= k) {
        ds.push(d);
        posOf[d] = pos;
      }
    }
    if (ds.length < k) continue;
    for (const combo of combos(ds, k)) {
      const cellSet = new Set<number>();
      for (const d of combo) for (const c of posOf[d]) cellSet.add(c);
      if (cellSet.size !== k) continue;
      const keep = combo.reduce((m, d) => m | bit(d), 0);
      const cells = [...cellSet].sort((a, b) => a - b);
      const elim: Elim[] = [];
      for (const c of cells) for (const d of digitsOf(s.cands[c] & ~keep)) elim.push({ cell: c, digit: d });
      if (elim.length) return { tech, elim, units: [u], pattern: cells, digits: combo };
    }
  }
  return null;
}

export const nakedPair = (s: LState) => nakedSubset(s, 2, 'naked-pair');
export const hiddenPair = (s: LState) => hiddenSubset(s, 2, 'hidden-pair');
export const nakedTriple = (s: LState) => nakedSubset(s, 3, 'naked-triple');
export const hiddenTriple = (s: LState) => hiddenSubset(s, 3, 'hidden-triple');

// ── T3/T4 피시 ────────────────────────────────
function fish(s: LState, size: number, tech: TechId): Step | null {
  const g = G(s);
  for (let d = 1; d <= 9; d++) {
    for (const rowsBase of [true, false]) {
      const lines: { line: number; cover: number; cells: number[] }[] = [];
      for (let i = 0; i < 9; i++) {
        const u = rowsBase ? i : 9 + i;
        const pos = positions(s, g, u, d);
        if (pos.length < 2 || pos.length > size) continue;
        const cover = pos.reduce((m, c) => m | (1 << (rowsBase ? colOf(c) : rowOf(c))), 0);
        lines.push({ line: u, cover, cells: pos });
      }
      if (lines.length < size) continue;
      for (const combo of combos(lines, size)) {
        const cover = combo.reduce((m, l) => m | l.cover, 0);
        if (popcount(cover) !== size) continue;
        const baseLines = combo.map((l) => l.line);
        const coverLines: number[] = [];
        const elim: Elim[] = [];
        for (let i = 0; i < 9; i++) {
          if (!(cover & (1 << i))) continue;
          const cu = rowsBase ? 9 + i : i;
          coverLines.push(cu);
          for (const c of g.units[cu]) {
            const baseIdx = rowsBase ? rowOf(c) : 9 + colOf(c);
            if (baseLines.includes(baseIdx)) continue;
            if (!s.values[c] && s.cands[c] & bit(d)) elim.push({ cell: c, digit: d });
          }
        }
        if (elim.length) {
          return {
            tech, elim, units: baseLines, pattern: combo.flatMap((l) => l.cells), digits: [d],
            info: { base: baseLines, cover: coverLines },
          };
        }
      }
    }
  }
  return null;
}

export const xWing = (s: LState) => fish(s, 2, 'x-wing');
export const swordfish = (s: LState) => fish(s, 3, 'swordfish');

// ── T4 ────────────────────────────────────────
export function xyWing(s: LState): Step | null {
  const g = G(s);
  const bi = (c: number) => !s.values[c] && popcount(s.cands[c]) === 2;
  for (let p = 0; p < 81; p++) {
    if (!bi(p)) continue;
    const [a, b] = digitsOf(s.cands[p]);
    for (const [x, y] of [[a, b], [b, a]]) {
      for (const q1 of g.peers[p]) {
        if (!bi(q1) || !(s.cands[q1] & bit(x)) || s.cands[q1] & bit(y)) continue;
        const z = digitsOf(s.cands[q1] & ~bit(x))[0];
        for (const q2 of g.peers[p]) {
          if (q2 === q1 || !bi(q2) || s.cands[q2] !== (bit(y) | bit(z))) continue;
          const elim: Elim[] = [];
          for (let c = 0; c < 81; c++) {
            if (c === p || c === q1 || c === q2 || s.values[c]) continue;
            if (s.cands[c] & bit(z) && seesIn(g, c, q1) && seesIn(g, c, q2)) elim.push({ cell: c, digit: z });
          }
          if (elim.length) {
            return {
              tech: 'xy-wing', elim, units: [], pattern: [p, q1, q2], digits: [x, y, z],
              info: { pivot: p, pincers: [q1, q2] },
            };
          }
        }
      }
    }
  }
  return null;
}

export function remotePair(s: LState): Step | null {
  const g = G(s);
  const groups = new Map<number, number[]>();
  for (let c = 0; c < 81; c++) {
    if (!s.values[c] && popcount(s.cands[c]) === 2) {
      const gr = groups.get(s.cands[c]) ?? [];
      gr.push(c);
      groups.set(s.cands[c], gr);
    }
  }
  for (const [mask, cells] of groups) {
    if (cells.length < 4) continue;
    for (const u of cells) {
      // u 에서 BFS
      const dist = new Map<number, number>([[u, 0]]);
      const parent = new Map<number, number>();
      const q = [u];
      while (q.length) {
        const x = q.shift()!;
        for (const y of cells) {
          if (!dist.has(y) && seesIn(g, x, y)) {
            dist.set(y, dist.get(x)! + 1);
            parent.set(y, x);
            q.push(y);
          }
        }
      }
      for (const [v, dv] of dist) {
        if (dv < 3 || dv % 2 === 0 || v < u) continue;
        const elim: Elim[] = [];
        for (let c = 0; c < 81; c++) {
          if (s.values[c] || dist.has(c) || !(s.cands[c] & mask)) continue;
          if (seesIn(g, c, u) && seesIn(g, c, v)) for (const d of digitsOf(s.cands[c] & mask)) elim.push({ cell: c, digit: d });
        }
        if (elim.length) {
          const chain = [v];
          while (chain[chain.length - 1] !== u) chain.push(parent.get(chain[chain.length - 1])!);
          chain.reverse();
          return { tech: 'remote-pair', elim, units: [], pattern: chain, digits: digitsOf(mask), info: { chain } };
        }
      }
    }
  }
  return null;
}

export function xChain(s: LState): Step | null {
  const g = G(s);
  for (const maxLinks of [3, 5, 7]) {
    for (let d = 1; d <= 9; d++) {
      const nodes: number[] = [];
      for (let c = 0; c < 81; c++) if (!s.values[c] && s.cands[c] & bit(d)) nodes.push(c);
      const strong = new Map<number, number[]>();
      for (let u = 0; u < g.units.length; u++) {
        const pos = positions(s, g, u, d);
        if (pos.length !== 2) continue;
        const [a, b] = pos;
        if (!(strong.get(a) ?? []).includes(b)) strong.set(a, [...(strong.get(a) ?? []), b]);
        if (!(strong.get(b) ?? []).includes(a)) strong.set(b, [...(strong.get(b) ?? []), a]);
      }
      const linked = nodes.filter((c) => strong.has(c));
      const path: number[] = [];
      const onPath = new Set<number>();
      let found: Step | null = null;

      const tryTargets = () => {
        const a = path[0];
        const e = path[path.length - 1];
        const elim: Elim[] = [];
        for (const c of nodes) if (!onPath.has(c) && seesIn(g, c, a) && seesIn(g, c, e)) elim.push({ cell: c, digit: d });
        if (elim.length) {
          found = { tech: 'x-chain', elim, units: [], pattern: path.slice(), digits: [d], info: { chain: path.slice() } };
        }
      };

      const dfsStrong = (): void => {
        const last = path[path.length - 1];
        for (const nb of strong.get(last) ?? []) {
          if (onPath.has(nb)) continue;
          path.push(nb);
          onPath.add(nb);
          const links = path.length - 1;
          if (links >= 3) tryTargets();
          if (!found && links + 2 <= maxLinks) {
            for (const w of linked) {
              if (onPath.has(w) || !seesIn(g, nb, w)) continue;
              path.push(w);
              onPath.add(w);
              dfsStrong();
              path.pop();
              onPath.delete(w);
              if (found) break;
            }
          }
          path.pop();
          onPath.delete(nb);
          if (found) return;
        }
      };

      for (const start of linked) {
        path.push(start);
        onPath.add(start);
        dfsStrong();
        path.pop();
        onPath.delete(start);
        if (found) return found;
      }
    }
  }
  return null;
}

// ── 킬러 (T3) ─────────────────────────────────
export interface SumResult {
  /** 칸별로 가능한 숫자 */
  masks: number[];
  /** 가능한 숫자 조합 (중복 없는 집합 마스크) */
  sets: number[];
  /** 모든 경우에 들어가는 숫자 */
  required: number;
}

/**
 * 합 조건 풀이: cells 에 칸별 후보(masks) 안의 숫자를 넣어 합이 sum 이 되는 모든 경우.
 * 서로 보는 칸(distinct)끼리는 다른 숫자. 경우가 없으면 null.
 */
export function sumOptions(cells: number[], sum: number, masks: number[], distinct: (a: number, b: number) => boolean): SumResult | null {
  const n = cells.length;
  let allDistinct = true;
  for (let i = 0; i < n && allDistinct; i++) for (let j = i + 1; j < n; j++) if (!distinct(cells[i], cells[j])) { allDistinct = false; break; }
  if (allDistinct) return distinctSum(sum, masks);
  const out = new Array(n).fill(0);
  const sets = new Set<number>();
  let required = ALL;
  let any = false;
  const pick = new Array(n).fill(0);
  const minOf = masks.map((m) => (m ? digitsOf(m)[0] : 99));
  const maxOf = masks.map((m) => (m ? digitsOf(m)[digitsOf(m).length - 1] : -99));
  const rec = (i: number, acc: number) => {
    if (i === n) {
      if (acc !== sum) return;
      any = true;
      let set = 0;
      for (let k = 0; k < n; k++) {
        out[k] |= bit(pick[k]);
        set |= bit(pick[k]);
      }
      sets.add(set);
      required &= set;
      return;
    }
    let lo = 0, hi = 0;
    for (let k = i + 1; k < n; k++) {
      lo += minOf[k];
      hi += maxOf[k];
    }
    for (const d of digitsOf(masks[i])) {
      const a = acc + d;
      if (a + lo > sum || a + hi < sum) continue;
      let ok = true;
      for (let k = 0; k < i; k++) if (pick[k] === d && distinct(cells[k], cells[i])) { ok = false; break; }
      if (!ok) continue;
      pick[i] = d;
      rec(i + 1, a);
    }
  };
  rec(0, 0);
  if (!any) return null;
  return { masks: out, sets: [...sets].sort((a, b) => a - b), required };
}

const SUM_CACHE = new Map<string, SumResult | null>();

/** 모든 칸이 서로 다른 경우: 합이 맞는 숫자 집합마다 칸 배정이 가능한지 확인 (결과는 캐시) */
function distinctSum(sum: number, masks: number[]): SumResult | null {
  const key = `${sum}|${masks.join(',')}`;
  const hit = SUM_CACHE.get(key);
  if (hit !== undefined) return hit;
  const n = masks.length;
  let res: SumResult | null = null;
  if (n >= 1 && n <= 9 && sum >= 0 && sum <= 45) {
    const union = masks.reduce((m, x) => m | x, 0);
    const out = new Array(n).fill(0);
    const sets: number[] = [];
    let required = ALL;
    const pick = new Array(n).fill(0);
    for (const S of COMBO[n][sum]) {
      if (S & ~union) continue;
      const local = new Array(n).fill(0);
      let found = false;
      const rec = (i: number, used: number) => {
        if (i === n) {
          found = true;
          for (let k = 0; k < n; k++) local[k] |= bit(pick[k]);
          return;
        }
        for (const d of digitsOf(masks[i] & S & ~used)) {
          pick[i] = d;
          rec(i + 1, used | bit(d));
        }
      };
      rec(0, 0);
      if (!found) continue;
      sets.push(S);
      required &= S;
      for (let k = 0; k < n; k++) out[k] |= local[k];
    }
    if (sets.length) res = { masks: out, sets, required };
  }
  if (SUM_CACHE.size > 200000) SUM_CACHE.clear();
  SUM_CACHE.set(key, res);
  return res;
}

const setDigits =(sets: number[]) => sets.map(digitsOf).sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));

export function cageCombo(s: LState): Step | null {
  const g = G(s);
  if (!g.cages.length) return null;
  const all = (a: number, b: number) => a !== b;
  const results: (SumResult | null)[] = [];
  // 1) 케이지 안 칸의 후보를 조합으로 제한
  for (let i = 0; i < g.cages.length; i++) {
    const cg = g.cages[i];
    const open = cg.cells.filter((c) => !s.values[c]);
    results.push(null);
    if (!open.length) continue;
    const rest = cg.sum - cg.cells.reduce((t, c) => t + (s.values[c] || 0), 0);
    const r = sumOptions(open, rest, open.map((c) => s.cands[c]), all);
    results[i] = r;
    if (!r) continue;
    const info: CageInfo = {
      kind: open.length === 1 ? 'last' : 'restrict', cells: cg.cells, open, total: cg.sum, rest, combos: setDigits(r.sets),
    };
    if (open.length === 1) {
      const d = digitsOf(r.masks[0])[0];
      return { tech: 'cage-combo', place: { cell: open[0], digit: d }, units: [], pattern: cg.cells, digits: [d], info: { cage: info } };
    }
    const elim: Elim[] = [];
    open.forEach((c, k) => {
      for (const d of digitsOf(s.cands[c] & ~r.masks[k])) elim.push({ cell: c, digit: d });
    });
    if (elim.length) {
      return { tech: 'cage-combo', elim, units: [], pattern: cg.cells, digits: digitsOf(r.sets.reduce((m, x) => m | x, 0)), info: { cage: info } };
    }
  }
  // 2) 케이지에 꼭 들어가는 숫자: 그 숫자가 올 수 있는 케이지 칸을 모두 보는 바깥 칸에서 지운다
  for (let i = 0; i < g.cages.length; i++) {
    const r = results[i];
    if (!r) continue;
    const cg = g.cages[i];
    const open = cg.cells.filter((c) => !s.values[c]);
    for (const d of digitsOf(r.required)) {
      const holders = open.filter((c) => s.cands[c] & bit(d));
      if (!holders.length) continue;
      const elim: Elim[] = [];
      for (let c = 0; c < 81; c++) {
        if (s.values[c] || g.cageOf[c] === i || !(s.cands[c] & bit(d))) continue;
        if (holders.every((h) => seesIn(g, c, h))) elim.push({ cell: c, digit: d });
      }
      if (elim.length) {
        const rest = cg.sum - cg.cells.reduce((t, c) => t + (s.values[c] || 0), 0);
        const info: CageInfo = {
          kind: 'required', cells: cg.cells, open, total: cg.sum, rest, combos: setDigits(r.sets), digit: d, holders,
        };
        return { tech: 'cage-combo', elim, units: [], pattern: holders, digits: [d], info: { cage: info } };
      }
    }
  }
  return null;
}

interface Region { name: string; cells: number[]; k: number; units: number[] }
const regionCache = new WeakMap<Geo, Region[]>();
function regionsOf(g: Geo): Region[] {
  const hit = regionCache.get(g);
  if (hit) return hit;
  const out: Region[] = [];
  const span = (a: number, b: number, unit: string) => (a === b ? `${a}${unit}` : `${a}~${b}${unit}`);
  for (let b = 0; b < 9; b++) out.push({ name: `${b + 1}번 상자`, cells: g.units[18 + b], k: 1, units: [18 + b] });
  for (let k = 1; k <= 3; k++) {
    for (const rows of [true, false]) {
      for (let a = 0; a + k <= 9; a++) {
        const us = Array.from({ length: k }, (_, i) => (rows ? 0 : 9) + a + i);
        out.push({ name: span(a + 1, a + k, rows ? '행' : '열'), cells: us.flatMap((u) => g.units[u]), k, units: us });
      }
    }
  }
  regionCache.set(g, out);
  return out;
}

/** 45 규칙: 행·열·상자 묶음의 합(45×k)에서 안에 완전히 든 케이지 합을 빼면, 걸친 케이지의 안쪽(또는 바깥쪽) 칸 합이 나온다 */
export function innieOutie(s: LState): Step | null {
  const g = G(s);
  if (!g.cages.length) return null;
  const sees = (a: number, b: number) => seesIn(g, a, b);
  for (const R of regionsOf(g)) {
    const inR = new Set(R.cells);
    const touched = [...new Set(R.cells.map((c) => g.cageOf[c]))].filter((i) => i >= 0).sort((a, b) => a - b);
    let insideSum = 0, partialSum = 0;
    const innies: number[] = [], outies: number[] = [], partialCells: number[] = [];
    for (const i of touched) {
      const cg = g.cages[i];
      if (cg.cells.every((c) => inR.has(c))) insideSum += cg.sum;
      else {
        partialSum += cg.sum;
        for (const c of cg.cells) {
          partialCells.push(c);
          (inR.has(c) ? innies : outies).push(c);
        }
      }
    }
    // 케이지가 없는 칸도 합을 모르는 안쪽 칸이다 (이때 바깥쪽 합은 알 수 없음)
    const uncovered = R.cells.filter((c) => g.cageOf[c] < 0);
    innies.push(...uncovered);
    if (!innies.length) continue;
    const regionSum = 45 * R.k;
    const innieSum = regionSum - insideSum;
    const outieSum = partialSum - innieSum;
    const kinds = uncovered.length ? [['innie', innies, innieSum] as const] : [['innie', innies, innieSum] as const, ['outie', outies, outieSum] as const];
    for (const [kind, cells, total] of kinds) {
      const open = cells.filter((c) => !s.values[c]).sort((a, b) => a - b);
      if (!open.length || open.length > 4) continue;
      const rest = total - cells.reduce((t, c) => t + (s.values[c] || 0), 0);
      const r = sumOptions(open, rest, open.map((c) => s.cands[c]), sees);
      if (!r) continue;
      const info: CageInfo = {
        kind, cells: [...cells].sort((a, b) => a - b), open, total, rest, combos: setDigits(r.sets),
        region: R.name, regionCells: R.cells, regionSum, insideSum, partialSum, partialCells: partialCells.sort((a, b) => a - b),
      };
      if (open.length === 1) {
        const d = digitsOf(r.masks[0])[0];
        return { tech: 'innie-outie', place: { cell: open[0], digit: d }, units: R.units, pattern: open, digits: [d], info: { cage: info } };
      }
      const elim: Elim[] = [];
      open.forEach((c, k) => {
        for (const d of digitsOf(s.cands[c] & ~r.masks[k])) elim.push({ cell: c, digit: d });
      });
      if (elim.length) {
        return { tech: 'innie-outie', elim, units: R.units, pattern: open, digits: digitsOf(r.masks.reduce((m, x) => m | x, 0)), info: { cage: info } };
      }
    }
  }
  return null;
}

// ── 순서·단계 ─────────────────────────────────
type TechEntry = { id: TechId; tier: 1 | 2 | 3 | 4; fn: (s: LState) => Step | null };

/** 클래식 기법 (기법 도감 연습 문제가 있는 목록) */
export const TECHNIQUES: TechEntry[] = [
  { id: 'full-house', tier: 1, fn: fullHouse },
  { id: 'hidden-single', tier: 1, fn: hiddenSingle },
  { id: 'naked-single', tier: 1, fn: nakedSingle },
  { id: 'pointing', tier: 2, fn: pointing },
  { id: 'box-line', tier: 2, fn: boxLine },
  { id: 'naked-pair', tier: 2, fn: nakedPair },
  { id: 'hidden-pair', tier: 2, fn: hiddenPair },
  { id: 'naked-triple', tier: 3, fn: nakedTriple },
  { id: 'hidden-triple', tier: 3, fn: hiddenTriple },
  { id: 'x-wing', tier: 3, fn: xWing },
  { id: 'swordfish', tier: 4, fn: swordfish },
  { id: 'xy-wing', tier: 4, fn: xyWing },
  { id: 'remote-pair', tier: 4, fn: remotePair },
  { id: 'x-chain', tier: 4, fn: xChain },
];

/** 킬러 기법 (T3) */
export const CAGE_TECHNIQUES: TechEntry[] = [
  { id: 'cage-combo', tier: 3, fn: cageCombo },
  { id: 'innie-outie', tier: 3, fn: innieOutie },
];

/** 킬러 스도쿠의 시도 순서: T1 → T2 → 케이지 기법 → 클래식 T3 → T4 */
export const KILLER_TECHNIQUES: TechEntry[] = [
  ...TECHNIQUES.filter((t) => t.tier <= 2), ...CAGE_TECHNIQUES, ...TECHNIQUES.filter((t) => t.tier >= 3),
];

export const TECH_TIER: Record<TechId, 1 | 2 | 3 | 4> = Object.fromEntries(
  KILLER_TECHNIQUES.map((t) => [t.id, t.tier]),
) as Record<TechId, 1 | 2 | 3 | 4>;

export const TECH_ORDER: Record<TechId, number> = Object.fromEntries(
  KILLER_TECHNIQUES.map((t, i) => [t.id, i]),
) as Record<TechId, number>;

/** 가장 쉬운 기법부터 시도해 다음 한 단계 */
export function nextStep(s: LState): Step | null {
  for (const t of G(s).cages.length ? KILLER_TECHNIQUES : TECHNIQUES) {
    const step = t.fn(s);
    if (step) return step;
  }
  return null;
}
