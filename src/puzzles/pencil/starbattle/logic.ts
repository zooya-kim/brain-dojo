/**
 * 스타 배틀 논리: 판 구조, 사람 기법 솔버(등급·힌트 공용), 해 개수 세기.
 *
 * 칸 상태: UNK 미정 / STAR 별 / DOT 별 없음.
 * 단위(unit): 0..n-1 행, n..2n-1 열, 2n..3n-1 영역.
 *
 * 기법 (쉬운 것부터 시도, 등급 = 꼭 필요했던 가장 어려운 단계)
 *   P1 sb-neighbor 별 주변 지우기 · sb-full 다 찬 줄 · sb-exact 남은 칸 = 남은 별 · sb-confine 한 줄에 갇힌 영역
 *   P2 sb-claim  N개 영역이 N줄 차지 · sb-block 막는 칸(별을 두면 어떤 줄·영역이 별 자리를 잃음)
 *   P3 sb-2x2    2×2 블록 세기 (남은 칸을 필요한 별 수만큼의 2×2 칸으로 덮기)
 *   P4 sb-assume 가정·모순 (한 칸을 가정하고 P1~P3로 이어 가 모순)
 */
import { josa } from '../../../core/korean';
import type { SbPuzzle } from './types';

export const UNK = 0;
export const STAR = 1;
export const DOT = 2;

export interface Geo {
  n: number;
  k: number;
  N: number;
  region: number[];
  units: number[][];
  /** 칸 → [행 단위, 열 단위, 영역 단위] */
  unitsOf: number[][];
  /** 8방향 이웃 */
  nbrs: number[][];
}

const geoCache = new WeakMap<object, Geo>();

export function geoOf(p: SbPuzzle): Geo {
  const hit = geoCache.get(p);
  if (hit) return hit;
  const { n, k } = p;
  const N = n * n;
  const units: number[][] = Array.from({ length: 3 * n }, () => []);
  const unitsOf: number[][] = [];
  const nbrs: number[][] = [];
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / n), c = i % n;
    const g = p.regions[i];
    units[r].push(i);
    units[n + c].push(i);
    units[2 * n + g].push(i);
    unitsOf.push([r, n + c, 2 * n + g]);
    const nb: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) nb.push(rr * n + cc);
    }
    nbrs.push(nb);
  }
  const geo: Geo = { n, k, N, region: p.regions, units, unitsOf, nbrs };
  geoCache.set(p, geo);
  return geo;
}

// ── 이름 ─────────────────────────────────────────
export const cellName = (n: number, i: number) => `${Math.floor(i / n) + 1}행 ${(i % n) + 1}열`;

export function cellList(n: number, cells: number[]): string {
  const s = [...cells].sort((a, b) => a - b).map((c) => cellName(n, c));
  return s.length > 4 ? `${s.slice(0, 3).join(', ')} 등 ${s.length}칸` : s.join(', ');
}

export function unitName(g: Geo, u: number): string {
  const { n } = g;
  if (u < n) return `${u + 1}행`;
  if (u < 2 * n) return `${u - n + 1}열`;
  return `${josa(cellName(n, g.units[u][0]), '이', '가')} 속한 영역`;
}

/** 힌트 표시용 단위 키: r3 / c5 / g2 */
export function unitKey(g: Geo, u: number): string {
  const { n } = g;
  if (u < n) return `r${u}`;
  if (u < 2 * n) return `c${u - n}`;
  return `g${u - 2 * n}`;
}

const adj = (n: number, a: number, b: number) =>
  Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs((a % n) - (b % n)) <= 1;

/** cells 안에 서로 닿지 않는 칸을 need 개 고를 수 있는가 */
export function canPlace(n: number, cells: number[], need: number): boolean {
  if (need <= 0) return true;
  if (cells.length < need) return false;
  // 상한: 짝수 좌표로 맞춘 2×2 칸 하나에는 별이 하나뿐
  const tiles = new Set<number>();
  for (const c of cells) tiles.add((Math.floor(c / n) >> 1) * 64 + ((c % n) >> 1));
  if (tiles.size < need) return false;
  const c0 = cells[0];
  const rest = cells.slice(1);
  if (canPlace(n, rest.filter((x) => !adj(n, c0, x)), need - 1)) return true;
  return canPlace(n, rest, need);
}

// ── 단계 ─────────────────────────────────────────
export type TechId = 'sb-neighbor' | 'sb-full' | 'sb-exact' | 'sb-confine' | 'sb-claim' | 'sb-block' | 'sb-2x2' | 'sb-assume';

/** w = 세부 난이도 점수 가중치 */
export const TECH: Record<TechId, { level: 1 | 2 | 3 | 4; w: number; name: string; desc: string }> = {
  'sb-neighbor': { level: 1, w: 1, name: '별 주변 지우기', desc: '별은 가로·세로·대각선으로 붙을 수 없어서, 별을 둘러싼 8칸은 모두 비어요.' },
  'sb-full': { level: 1, w: 1, name: '다 찬 줄', desc: '별 수를 다 채운 행·열·영역의 나머지 칸은 모두 비어요.' },
  'sb-exact': { level: 1, w: 1, name: '남은 칸 = 남은 별', desc: '행·열·영역에 남은 칸 수가 더 필요한 별 수와 같으면 남은 칸이 모두 별이에요.' },
  'sb-confine': { level: 1, w: 2, name: '한 줄에 갇힌 영역', desc: '한 영역의 남은 칸이 모두 한 행(열) 안에 있으면 그 행(열)의 별은 그 영역이 가져가요. 거꾸로 한 행의 남은 칸이 한 영역 안에만 있어도 마찬가지예요.' },
  'sb-claim': { level: 2, w: 4, name: 'N개 영역이 N줄 차지', desc: '영역 N개의 남은 칸이 모두 N개 행(열) 안에 있으면, 그 N줄의 별은 모두 이 영역들이 가져가요. 그 줄의 다른 칸은 비어요.' },
  'sb-block': { level: 2, w: 3, name: '막는 칸', desc: '어떤 칸에 별을 두면 그 칸과 주변이 막혀 어느 행·열·영역에 별 놓을 자리가 모자라게 된다면, 그 칸은 비어요.' },
  'sb-2x2': { level: 3, w: 10, name: '2×2 블록 세기', desc: '2×2 칸 하나에는 별이 많아야 1개예요. 줄·영역의 남은 칸을 필요한 별 수만큼의 2×2 칸으로 덮을 수 있으면 각 2×2 칸에 별이 꼭 1개씩 들어가요.' },
  'sb-assume': { level: 4, w: 30, name: '가정·모순', desc: '한 칸을 별(또는 빈칸)이라고 가정하고 추론을 이어 가 모순이 생기면, 그 반대가 답이에요.' },
};

export interface Step {
  tech: TechId;
  level: 1 | 2 | 3 | 4;
  stars: number[];
  dots: number[];
  /** 살펴볼 단위 */
  units: number[];
  /** 살펴볼 칸 / 패턴 */
  cells: number[];
  /** 힌트 1 */
  look: string;
  /** 힌트 3 이유 */
  why: string;
}

interface Sum {
  stars: number[];
  unk: number[][];
}

function summarize(g: Geo, cells: number[]): Sum {
  const stars = new Array(g.units.length).fill(0);
  const unk: number[][] = g.units.map(() => []);
  for (let i = 0; i < g.N; i++) {
    if (cells[i] === STAR) for (const u of g.unitsOf[i]) stars[u]++;
    else if (cells[i] === UNK) for (const u of g.unitsOf[i]) unk[u].push(i);
  }
  return { stars, unk };
}

const mk = (tech: TechId, p: Omit<Step, 'tech' | 'level'>): Step => ({ tech, level: TECH[tech].level, ...p });

// ── P1 ──────────────────────────────────────────
function tNeighbor(g: Geo, cells: number[]): Step | null {
  for (let i = 0; i < g.N; i++) {
    if (cells[i] !== STAR) continue;
    const d = g.nbrs[i].filter((j) => cells[j] === UNK);
    if (!d.length) continue;
    const nm = cellName(g.n, i);
    return mk('sb-neighbor', {
      stars: [], dots: d, units: [], cells: [i],
      look: `${nm}의 별 주변을 보세요.`,
      why: `별끼리는 대각선으로도 붙을 수 없어요. ${nm} 별을 둘러싼 칸(${cellList(g.n, d)})에는 별이 들어갈 수 없어요.`,
    });
  }
  return null;
}

function tFull(g: Geo, _cells: number[], s: Sum): Step | null {
  for (let u = 0; u < g.units.length; u++) {
    if (s.stars[u] !== g.k || !s.unk[u].length) continue;
    const nm = unitName(g, u);
    return mk('sb-full', {
      stars: [], dots: s.unk[u], units: [u], cells: [],
      look: `${josa(nm, '을', '를')} 보세요.`,
      why: `${nm}에는 이미 별이 ${g.k}개 있어요. 나머지 칸(${cellList(g.n, s.unk[u])})은 모두 비어요.`,
    });
  }
  return null;
}

function tExact(g: Geo, _cells: number[], s: Sum): Step | null {
  for (let u = 0; u < g.units.length; u++) {
    const need = g.k - s.stars[u];
    if (need <= 0 || s.unk[u].length !== need) continue;
    const nm = unitName(g, u);
    return mk('sb-exact', {
      stars: s.unk[u], dots: [], units: [u], cells: [],
      look: `${josa(nm, '을', '를')} 보세요.`,
      why: `${nm}에는 별이 ${need}개 ${s.stars[u] ? '더 ' : ''}필요한데 별을 놓을 수 있는 칸이 ${cellList(g.n, s.unk[u])}뿐이에요. 그래서 ${need > 1 ? '이 칸들이 모두' : '이 칸이'} 별이에요.`,
    });
  }
  return null;
}

/** 단위 u 의 남은 칸이 놓인 행(axis 0) 또는 열(axis 1) 단위 목록 */
function linesOf(g: Geo, cells: number[], axis: 0 | 1): number[] {
  const set = new Set<number>();
  for (const c of cells) set.add(axis === 0 ? Math.floor(c / g.n) : g.n + (c % g.n));
  return [...set].sort((a, b) => a - b);
}

function regionsOf(g: Geo, cells: number[]): number[] {
  return [...new Set(cells.map((c) => 2 * g.n + g.region[c]))].sort((a, b) => a - b);
}

function tConfine(g: Geo, _cells: number[], s: Sum): Step | null {
  const { n, k } = g;
  const need = (u: number) => k - s.stars[u];
  for (let gr = 2 * n; gr < 3 * n; gr++) {
    if (need(gr) <= 0 || !s.unk[gr].length) continue;
    for (const axis of [0, 1] as const) {
      const ls = linesOf(g, s.unk[gr], axis);
      if (ls.length !== 1 || need(ls[0]) !== need(gr)) continue;
      const line = ls[0];
      const out = s.unk[line].filter((c) => 2 * n + g.region[c] !== gr);
      if (!out.length) continue;
      const rn = unitName(g, gr), ln = unitName(g, line);
      return mk('sb-confine', {
        stars: [], dots: out, units: [gr, line], cells: s.unk[gr],
        look: `${josa(rn, '을', '를')} 보세요.`,
        why: `${rn}의 남은 칸이 모두 ${ln} 안에 있어요. ${ln}에 들어갈 별 ${need(line)}개를 이 영역이 가져가므로, ${ln}의 다른 칸(${cellList(n, out)})은 비어요.`,
      });
    }
  }
  for (let line = 0; line < 2 * n; line++) {
    if (need(line) <= 0 || !s.unk[line].length) continue;
    const rs = regionsOf(g, s.unk[line]);
    if (rs.length !== 1 || need(rs[0]) !== need(line)) continue;
    const gr = rs[0];
    const out = s.unk[gr].filter((c) => !g.unitsOf[c].includes(line));
    if (!out.length) continue;
    const rn = unitName(g, gr), ln = unitName(g, line);
    return mk('sb-confine', {
      stars: [], dots: out, units: [line, gr], cells: s.unk[line],
      look: `${josa(ln, '을', '를')} 보세요.`,
      why: `${ln}의 남은 칸이 모두 ${rn} 안에 있어요. ${rn}의 별 ${need(gr)}개는 ${ln}에서 나와야 하므로, 이 영역의 다른 칸(${cellList(n, out)})은 비어요.`,
    });
  }
  return null;
}

// ── P2 ──────────────────────────────────────────
function* combos<T>(arr: T[], m: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === m) { yield acc.slice(); return; }
  for (let i = start; i <= arr.length - (m - acc.length); i++) {
    acc.push(arr[i]);
    yield* combos(arr, m, i + 1, acc);
    acc.pop();
  }
}

const lineRange = (g: Geo, ls: number[]) => ls.map((l) => unitName(g, l)).join('·');

function tClaim(g: Geo, _cells: number[], s: Sum): Step | null {
  const { n, k } = g;
  const need = (u: number) => k - s.stars[u];
  const maxN = Math.min(5, Math.floor(n / 2));
  for (let m = 2; m <= maxN; m++) {
    for (const axis of [0, 1] as const) {
      // 영역 m개 → 줄 m개
      const regs: number[] = [];
      const span = new Map<number, number[]>();
      for (let gr = 2 * n; gr < 3 * n; gr++) {
        if (need(gr) <= 0 || !s.unk[gr].length) continue;
        const ls = linesOf(g, s.unk[gr], axis);
        if (ls.length <= m) { regs.push(gr); span.set(gr, ls); }
      }
      for (const set of combos(regs, m)) {
        const lines = new Set<number>();
        for (const gr of set) for (const l of span.get(gr)!) lines.add(l);
        if (lines.size !== m) continue;
        const ls = [...lines].sort((a, b) => a - b);
        const sumR = set.reduce((a, gr) => a + need(gr), 0);
        const sumL = ls.reduce((a, l) => a + need(l), 0);
        if (sumR !== sumL) continue;
        const inSet = new Set(set);
        const out: number[] = [];
        for (const l of ls) for (const c of s.unk[l]) if (!inSet.has(2 * n + g.region[c])) out.push(c);
        if (!out.length) continue;
        const lr = lineRange(g, ls);
        return mk('sb-claim', {
          stars: [], dots: out, units: [...set, ...ls], cells: set.flatMap((gr) => s.unk[gr]),
          look: `${josa(lr, '과', '와')} 그 안에 남은 칸이 몰린 영역 ${m}개를 보세요.`,
          why: `표시한 영역 ${m}개의 남은 칸이 모두 ${lr} 안에 있어요. 이 ${m}줄에 들어갈 별 ${sumL}개를 이 영역들이 모두 가져가므로, ${lr}의 다른 칸(${cellList(n, out)})은 비어요.`,
        });
      }
      // 줄 m개 → 영역 m개
      const lines: number[] = [];
      const regsOf = new Map<number, number[]>();
      const base = axis === 0 ? 0 : n;
      for (let l = base; l < base + n; l++) {
        if (need(l) <= 0 || !s.unk[l].length) continue;
        const rs = regionsOf(g, s.unk[l]);
        if (rs.length <= m) { lines.push(l); regsOf.set(l, rs); }
      }
      for (const set of combos(lines, m)) {
        const rset = new Set<number>();
        for (const l of set) for (const r of regsOf.get(l)!) rset.add(r);
        if (rset.size !== m) continue;
        const rs = [...rset];
        const sumR = rs.reduce((a, gr) => a + need(gr), 0);
        const sumL = set.reduce((a, l) => a + need(l), 0);
        if (sumR !== sumL) continue;
        const lineSet = new Set(set);
        const out: number[] = [];
        for (const gr of rs) for (const c of s.unk[gr]) if (!lineSet.has(g.unitsOf[c][axis])) out.push(c);
        if (!out.length) continue;
        const lr = lineRange(g, set);
        return mk('sb-claim', {
          stars: [], dots: out, units: [...set, ...rs], cells: set.flatMap((l) => s.unk[l]),
          look: `${josa(lr, '을', '를')} 보세요. 남은 칸이 영역 ${m}개 안에만 있어요.`,
          why: `${lr}의 남은 칸이 모두 표시한 영역 ${m}개 안에 있어요. 이 영역들의 별 ${sumR}개는 모두 ${lr}에서 나와야 하므로, 영역의 다른 칸(${cellList(n, out)})은 비어요.`,
        });
      }
    }
  }
  return null;
}

function tBlock(g: Geo, cells: number[], s: Sum): Step | null {
  const { n, k } = g;
  for (let x = 0; x < g.N; x++) {
    if (cells[x] !== UNK) continue;
    const removed = new Set<number>([x, ...g.nbrs[x].filter((j) => cells[j] === UNK)]);
    const touched = new Set<number>();
    for (const c of removed) for (const u of g.unitsOf[c]) touched.add(u);
    for (const u of [...touched].sort((a, b) => a - b)) {
      const own = g.unitsOf[x].includes(u);
      const needAfter = k - s.stars[u] - (own ? 1 : 0);
      const left = s.unk[u].filter((c) => !removed.has(c));
      if (canPlace(n, left, needAfter)) continue;
      const xn = cellName(n, x), un = unitName(g, u);
      return mk('sb-block', {
        stars: [], dots: [x], units: [u], cells: [x],
        look: `${josa(un, '을', '를')} 보세요. 이 근처에 별이 들어갈 수 없는 칸이 있어요.`,
        why: `${xn}에 별을 두면 그 칸과 둘레 8칸이 모두 막혀서 ${un}에 별 ${needAfter}개를 더 놓을 자리가 남지 않아요. 그래서 ${josa(xn, '은', '는')} 비어요.`,
      });
    }
  }
  return null;
}

// ── P3 ──────────────────────────────────────────
interface Target { name: string; units: number[]; cells: number[]; need: number }

function windowCells(n: number, tl: number): number[] {
  return [tl, tl + 1, tl + n, tl + n + 1];
}

/** U 를 정확히 need 개의 2×2 칸으로 덮는 방법들 (왼쪽 위 칸 번호) */
function findCovers(n: number, U: number[], need: number, onCover: (wins: number[]) => boolean): void {
  const wins: number[] = [];
  const covered = (c: number) => wins.some((tl) => {
    const dr = Math.floor(c / n) - Math.floor(tl / n), dc = (c % n) - (tl % n);
    return dr >= 0 && dr <= 1 && dc >= 0 && dc <= 1;
  });
  let stop = false;
  const rec = () => {
    if (stop) return;
    const first = U.find((c) => !covered(c));
    if (first === undefined) {
      if (wins.length === need && onCover(wins.slice())) stop = true;
      return;
    }
    if (wins.length >= need) return;
    const r = Math.floor(first / n), c = first % n;
    for (const [dr, dc] of [[0, 0], [0, -1], [-1, 0], [-1, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr > n - 2 || cc > n - 2) continue;
      wins.push(rr * n + cc);
      rec();
      wins.pop();
      if (stop) return;
    }
  };
  rec();
}

function t2x2(g: Geo, cells: number[], s: Sum): Step | null {
  const { n, k } = g;
  const targets: Target[] = [];
  for (let u = 0; u < 3 * n; u++) {
    const need = k - s.stars[u];
    if (need > 0 && s.unk[u].length) targets.push({ name: unitName(g, u), units: [u], cells: s.unk[u], need });
  }
  for (const axis of [0, 1] as const) {
    for (let a = 0; a + 1 < n; a++) {
      const u1 = axis * n + a, u2 = u1 + 1;
      const need = 2 * k - s.stars[u1] - s.stars[u2];
      const U = [...s.unk[u1], ...s.unk[u2]].sort((x, y) => x - y);
      if (need > 0 && U.length) targets.push({ name: `${a + 1}~${a + 2}${axis === 0 ? '행' : '열'}`, units: [u1, u2], cells: U, need });
    }
  }
  for (const t of targets) {
    let found: Step | null = null;
    const uset = new Set(t.cells);
    findCovers(n, t.cells, t.need, (wins) => {
      const stars = new Set<number>();
      const dots = new Set<number>();
      const hits = new Map<number, number>();
      for (const tl of wins) {
        const wc = windowCells(n, tl);
        const inU = wc.filter((c) => uset.has(c));
        if (inU.length === 1) stars.add(inU[0]);
        for (const c of wc) {
          if (uset.has(c)) hits.set(c, (hits.get(c) ?? 0) + 1);
          else if (cells[c] === UNK) dots.add(c);
        }
      }
      for (const [c, h] of hits) if (h > 1) dots.add(c);
      for (const c of stars) if (dots.has(c)) return false; // 모순 상태: 건너뜀
      if (!stars.size && !dots.size) return false;
      const st = [...stars].sort((a, b) => a - b);
      const dt = [...dots].sort((a, b) => a - b);
      const dotText = `2×2 칸 안의 나머지 칸(${cellList(n, dt)})은 비어요`;
      const res = st.length && dt.length
        ? `${cellList(n, st)}에는 별이 들어가고, ${dotText}.`
        : st.length ? `${cellList(n, st)}에 별이 들어가요.` : `${dotText}.`;
      found = mk('sb-2x2', {
        stars: st, dots: dt, units: t.units, cells: wins.flatMap((tl) => windowCells(n, tl)),
        look: `${josa(t.name, '을', '를')} 보세요. 2×2 칸으로 나눠 세어 보세요.`,
        why: `${t.name}에는 별이 ${t.need}개 더 필요한데, 남은 칸을 표시한 2×2 칸 ${t.need}개로 모두 덮을 수 있어요. 2×2 칸 하나에는 별이 많아야 1개이므로 각 2×2 칸에 별이 꼭 1개씩 들어가요. 그래서 ${res}`,
      });
      return true;
    });
    if (found) return found;
  }
  return null;
}

// ── 모순 검사 · 전파 ──────────────────────────────
export interface Broken { unit?: number; cells?: number[]; over?: boolean }

export function broken(g: Geo, cells: number[], s = summarize(g, cells)): Broken | null {
  for (let i = 0; i < g.N; i++) {
    if (cells[i] !== STAR) continue;
    for (const j of g.nbrs[i]) if (j > i && cells[j] === STAR) return { cells: [i, j] };
  }
  for (let u = 0; u < g.units.length; u++) {
    if (s.stars[u] > g.k) return { unit: u, over: true };
    if (!canPlace(g.n, s.unk[u], g.k - s.stars[u])) return { unit: u };
  }
  return null;
}

type Tech = (g: Geo, cells: number[], s: Sum) => Step | null;
const LEVELS: Tech[][] = [
  [tNeighbor, tFull, tExact, tConfine],
  [tClaim, tBlock],
  [t2x2],
];

export function applyStep(cells: number[], st: Step): void {
  for (const c of st.stars) cells[c] = STAR;
  for (const c of st.dots) cells[c] = DOT;
}

/** P1..maxLevel(≤3) 로 막힐 때까지 진행. 모순이면 Broken 반환 */
function propagate(g: Geo, cells: number[], maxLevel: number): Broken | null {
  for (let iter = 0; iter < 400; iter++) {
    const s = summarize(g, cells);
    const b = broken(g, cells, s);
    if (b) return b;
    let step: Step | null = null;
    for (let L = 0; L < maxLevel && !step; L++) for (const t of LEVELS[L]) { step = t(g, cells, s); if (step) break; }
    if (!step) return null;
    for (const c of step.stars) if (cells[c] !== UNK && cells[c] !== STAR) return { cells: [c] };
    for (const c of step.dots) if (cells[c] === STAR) return { cells: [c] };
    applyStep(cells, step);
  }
  return null;
}

function brokenText(g: Geo, b: Broken): string {
  if (b.unit !== undefined) {
    const un = unitName(g, b.unit);
    return b.over ? `${un}에 별이 ${g.k}개보다 많아져요` : `${un}에 별을 ${g.k}개 놓을 자리가 모자라요`;
  }
  return '별끼리 붙게 돼요';
}

function tAssume(g: Geo, cells: number[]): Step | null {
  const { n } = g;
  const unk = cells.map((v, i) => (v === UNK ? i : -1)).filter((i) => i >= 0);
  for (const maxLevel of [2, 3]) {
    for (const asStar of [true, false]) {
      for (const x of unk) {
        const trial = cells.slice();
        trial[x] = asStar ? STAR : DOT;
        const b = propagate(g, trial, maxLevel);
        if (!b) continue;
        const xn = cellName(n, x);
        return mk('sb-assume', {
          stars: asStar ? [] : [x], dots: asStar ? [x] : [], units: b.unit !== undefined ? [b.unit] : [], cells: [x],
          look: `${josa(xn, '을', '를')} 보세요. 여기에 별이 ${asStar ? '있다' : '없다'}고 가정해 보세요.`,
          why: `${xn}에 별이 ${asStar ? '있다' : '없다'}고 가정하고 추론을 이어 가면 ${brokenText(g, b)}(모순). 그래서 ${xn}에는 별이 ${asStar ? '없어요' : '있어요'}.`,
        });
      }
    }
  }
  return null;
}

/** 기법 하나만 시험 (테스트용) */
export function techStep(id: TechId, p: SbPuzzle, cells: number[]): Step | null {
  const g = geoOf(p);
  const s = summarize(g, cells);
  const table: Record<TechId, () => Step | null> = {
    'sb-neighbor': () => tNeighbor(g, cells),
    'sb-full': () => tFull(g, cells, s),
    'sb-exact': () => tExact(g, cells, s),
    'sb-confine': () => tConfine(g, cells, s),
    'sb-claim': () => tClaim(g, cells, s),
    'sb-block': () => tBlock(g, cells, s),
    'sb-2x2': () => t2x2(g, cells, s),
    'sb-assume': () => tAssume(g, cells),
  };
  return table[id]();
}

/** 현재 상태에서 다음 한 수 (가장 쉬운 기법부터) */
export function nextStep(g: Geo, cells: number[], maxLevel = 4): Step | null {
  const s = summarize(g, cells);
  for (let L = 0; L < Math.min(3, maxLevel); L++) {
    for (const t of LEVELS[L]) {
      const st = t(g, cells, s);
      if (st) return st;
    }
  }
  if (maxLevel >= 4) return tAssume(g, cells);
  return null;
}

export interface SolveTrace {
  solved: boolean;
  steps: Step[];
  cells: number[];
}

export function logicSolve(p: SbPuzzle, maxLevel = 4, start?: number[]): SolveTrace {
  const g = geoOf(p);
  const cells = start ? start.slice() : new Array(g.N).fill(UNK);
  const steps: Step[] = [];
  for (let iter = 0; iter < g.N * 4; iter++) {
    if (!cells.includes(UNK)) break;
    const st = nextStep(g, cells, maxLevel);
    if (!st) break;
    steps.push(st);
    applyStep(cells, st);
  }
  const solved = !cells.includes(UNK) && !broken(g, cells);
  return { solved, steps, cells };
}

// ── 해 개수 (완전 탐색) ────────────────────────────
const comboCache = new Map<string, number[]>();
function rowMasks(n: number, k: number): number[] {
  const key = `${n}/${k}`;
  const hit = comboCache.get(key);
  if (hit) return hit;
  const out: number[] = [];
  for (let m = 0; m < 1 << n; m++) {
    if (m & (m << 1)) continue;
    let pc = 0;
    for (let x = m; x; x &= x - 1) pc++;
    if (pc === k) out.push(m);
  }
  comboCache.set(key, out);
  return out;
}

/** 해를 limit 개까지 찾는다 (각 해는 '0'/'1' 문자열) */
export function findSolutions(p: SbPuzzle, limit: number): string[] {
  const { n, k } = p;
  const masks = rowMasks(n, k);
  const colCnt = new Array(n).fill(0);
  const regCnt = new Array(n).fill(0);
  // below[g][r] = 영역 g 의 r행보다 아래(r+1..) 칸 수
  const below: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let r = n - 2; r >= 0; r--) {
    for (let g = 0; g < n; g++) below[g][r] = below[g][r + 1];
    for (let c = 0; c < n; c++) below[p.regions[(r + 1) * n + c]][r]++;
  }
  const rows: number[] = [];
  const out: string[] = [];
  const dfs = (r: number, prev: number) => {
    if (out.length >= limit) return;
    if (r === n) {
      if (colCnt.every((x) => x === k) && regCnt.every((x) => x === k)) {
        const s = new Array(n * n).fill('0');
        rows.forEach((m, rr) => { for (let c = 0; c < n; c++) if (m & (1 << c)) s[rr * n + c] = '1'; });
        out.push(s.join(''));
      }
      return;
    }
    const block = prev | (prev << 1) | (prev >> 1);
    const rem = n - 1 - r;
    for (const m of masks) {
      if (m & block) continue;
      let ok = true;
      for (let c = 0; c < n && ok; c++) {
        if (!(m & (1 << c))) continue;
        if (colCnt[c] >= k || regCnt[p.regions[r * n + c]] >= k) ok = false;
      }
      if (!ok) continue;
      for (let c = 0; c < n; c++) if (m & (1 << c)) { colCnt[c]++; regCnt[p.regions[r * n + c]]++; }
      let feasible = true;
      // 같은 열에서 바로 아래 행은 쓸 수 없으므로 남은 행의 절반 정도만 쓸 수 있다
      for (let c = 0; c < n && feasible; c++) {
        const max = m & (1 << c) ? Math.floor(rem / 2) : Math.ceil(rem / 2);
        if (k - colCnt[c] > max) feasible = false;
      }
      for (let g = 0; g < n && feasible; g++) if (k - regCnt[g] > below[g][r]) feasible = false;
      if (feasible) {
        rows.push(m);
        dfs(r + 1, m);
        rows.pop();
      }
      for (let c = 0; c < n; c++) if (m & (1 << c)) { colCnt[c]--; regCnt[p.regions[r * n + c]]--; }
      if (out.length >= limit) return;
    }
  };
  dfs(0, 0);
  return out;
}

export function wellFormed(p: SbPuzzle): boolean {
  if (!p || !Number.isInteger(p.n) || !Number.isInteger(p.k) || p.n < 4 || p.n > 14 || p.k < 1 || p.k > 3) return false;
  if (!Array.isArray(p.regions) || p.regions.length !== p.n * p.n) return false;
  if (!p.regions.every((g) => Number.isInteger(g) && g >= 0 && g < p.n)) return false;
  // 영역은 모두 비어 있지 않고 이어져 있어야 한다
  for (let g = 0; g < p.n; g++) {
    const cells = p.regions.map((x, i) => (x === g ? i : -1)).filter((i) => i >= 0);
    if (!cells.length) return false;
    const seen = new Set([cells[0]]);
    const q = [cells[0]];
    while (q.length) {
      const c = q.pop()!;
      const r = Math.floor(c / p.n), cc = c % p.n;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr, c2 = cc + dc;
        if (rr < 0 || rr >= p.n || c2 < 0 || c2 >= p.n) continue;
        const j = rr * p.n + c2;
        if (p.regions[j] === g && !seen.has(j)) { seen.add(j); q.push(j); }
      }
    }
    if (seen.size !== cells.length) return false;
  }
  return true;
}

export function checkSolution(p: SbPuzzle, s: string): boolean {
  if (typeof s !== 'string' || s.length !== p.n * p.n || !/^[01]+$/.test(s)) return false;
  const g = geoOf(p);
  const cells = [...s].map((ch) => (ch === '1' ? STAR : DOT));
  const sum = summarize(g, cells);
  if (sum.stars.some((x) => x !== p.k)) return false;
  return !broken(g, cells, sum);
}
