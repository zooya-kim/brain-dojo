/**
 * 텐트 논리: 판 구조, 사람 기법 솔버(등급·힌트 공용), 해 개수 세기.
 *
 * 칸 상태(솔버): UNK 미정 / TENT 텐트 / GRASS 풀밭 / TREE 나무.
 * 단위(unit): 0..n-1 행, n..2n-1 열.
 *
 * 기법 (쉬운 것부터 시도, 등급 = 꼭 필요했던 가장 어려운 단계)
 *   P1 tn-far 나무와 먼 칸 · tn-neighbor 텐트 둘레 · tn-full 0 줄·다 찬 줄 · tn-exact 남은 칸 = 남은 텐트 · tn-lonely 나무 옆 한 칸
 *   P2 tn-slots 줄 칸 나누기(개수 + 인접 금지) · tn-block 막는 칸(텐트를 두면 줄이나 나무가 자리를 잃음)
 *   P3 tn-pair 짝 정해진 나무 · tn-match 1:1 짝짓기(홀 조건)
 *   P4 tn-assume 가정·모순
 */
import { josa } from '../../../core/korean';
import type { TnPuzzle } from './types';

export const UNK = 0;
export const TENT = 1;
export const GRASS = 2;
export const TREE = 3;

export interface Geo {
  n: number;
  N: number;
  isTree: boolean[];
  trees: number[];
  /** 위·아래·왼쪽·오른쪽 이웃 */
  orth: number[][];
  /** 8방향 이웃 */
  nbrs: number[][];
  /** 칸 → 옆(상하좌우) 나무 */
  treeAdj: number[][];
  clue: number[];
  units: number[][];
  unitsOf: number[][];
}

const geoCache = new WeakMap<object, Geo>();

export function geoOf(p: TnPuzzle): Geo {
  const hit = geoCache.get(p);
  if (hit) return hit;
  const { n } = p;
  const N = n * n;
  const isTree = new Array(N).fill(false);
  for (const t of p.trees) isTree[t] = true;
  const orth: number[][] = [];
  const nbrs: number[][] = [];
  const units: number[][] = Array.from({ length: 2 * n }, () => []);
  const unitsOf: number[][] = [];
  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / n), c = i % n;
    const o: number[] = [];
    for (const [dr, dc] of [[-1, 0], [0, -1], [0, 1], [1, 0]]) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) o.push(rr * n + cc);
    }
    orth.push(o);
    const nb: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) nb.push(rr * n + cc);
    }
    nbrs.push(nb);
    units[r].push(i);
    units[n + c].push(i);
    unitsOf.push([r, n + c]);
  }
  const treeAdj = orth.map((o, i) => (isTree[i] ? [] : o.filter((j) => isTree[j])));
  const geo: Geo = { n, N, isTree, trees: p.trees.slice().sort((a, b) => a - b), orth, nbrs, treeAdj, clue: [...p.rows, ...p.cols], units, unitsOf };
  geoCache.set(p, geo);
  return geo;
}

/** 플레이어 상태 → 솔버 칸 (나무 칸 표시) */
export function solverCells(g: Geo, cells: number[]): number[] {
  return cells.map((v, i) => (g.isTree[i] ? TREE : v === TENT || v === GRASS ? v : UNK));
}

// ── 이름 ─────────────────────────────────────────
export const cellName = (n: number, i: number) => `${Math.floor(i / n) + 1}행 ${(i % n) + 1}열`;
export function cellList(n: number, cells: number[]): string {
  const s = [...cells].sort((a, b) => a - b).map((c) => cellName(n, c));
  return s.length > 4 ? `${s.slice(0, 3).join(', ')} 등 ${s.length}칸` : s.join(', ');
}
const treeName = (n: number, t: number) => `${cellName(n, t)} 나무`;
const treeList = (n: number, ts: number[]) =>
  ts.length === 1 ? treeName(n, ts[0]) : `나무 ${ts.length}그루(${cellList(n, ts)})`;
export const unitName = (g: Geo, u: number) => (u < g.n ? `${u + 1}행` : `${u - g.n + 1}열`);
export const unitKey = (g: Geo, u: number) => (u < g.n ? `r${u}` : `c${u - g.n}`);

// ── 기법 표 ──────────────────────────────────────
export type TechId =
  | 'tn-far' | 'tn-neighbor' | 'tn-full' | 'tn-exact' | 'tn-lonely'
  | 'tn-slots' | 'tn-block' | 'tn-pair' | 'tn-match' | 'tn-assume';

/** w = 세부 난이도 점수 가중치 */
export const TECH: Record<TechId, { level: 1 | 2 | 3 | 4; w: number; name: string; desc: string }> = {
  'tn-far': { level: 1, w: 1, name: '나무와 먼 칸', desc: '텐트는 나무 바로 옆(위·아래·왼쪽·오른쪽)에만 놓여요. 옆에 나무가 없는 칸은 풀밭이에요.' },
  'tn-neighbor': { level: 1, w: 1, name: '텐트 둘레', desc: '텐트끼리는 대각선으로도 붙을 수 없어서, 텐트를 둘러싼 8칸은 모두 풀밭이에요.' },
  'tn-full': { level: 1, w: 1, name: '0 줄·다 찬 줄', desc: '숫자가 0인 줄, 또는 숫자만큼 텐트를 이미 놓은 줄의 나머지 칸은 풀밭이에요.' },
  'tn-exact': { level: 1, w: 1, name: '남은 칸 = 남은 텐트', desc: '줄에 남은 빈칸 수가 더 필요한 텐트 수와 같으면 남은 칸이 모두 텐트예요.' },
  'tn-lonely': { level: 1, w: 1, name: '나무 옆 한 칸', desc: '나무 옆에서 텐트를 둘 수 있는 칸이 하나뿐이면 그 칸이 텐트예요.' },
  'tn-slots': { level: 2, w: 3, name: '줄 칸 나누기', desc: '줄의 빈칸을 끊긴 토막으로 나눠 보세요. 텐트끼리 붙을 수 없으니 토막 길이 L에는 텐트가 많아야 (L+1)÷2개예요. 그 합이 필요한 수와 같으면 자리가 정해져요.' },
  'tn-block': { level: 2, w: 3, name: '막는 칸', desc: '어떤 칸에 텐트를 두면 둘레가 풀밭이 되어 어느 줄이나 나무가 텐트 자리를 잃는다면, 그 칸은 풀밭이에요.' },
  'tn-pair': { level: 3, w: 8, name: '짝 정해진 나무', desc: '나무와 텐트는 1:1로 짝을 지어요. 짝이 정해진 나무 옆에만 붙은 칸에는 텐트가 올 수 없어요.' },
  'tn-match': { level: 3, w: 10, name: '1:1 짝짓기', desc: '나무 몇 그루가 쓸 수 있는 텐트 자리가 나무 수보다 적거나, 텐트 몇 개가 짝지을 나무가 모자라면 그 배치는 불가능해요.' },
  'tn-assume': { level: 4, w: 30, name: '가정·모순', desc: '한 칸을 텐트(또는 풀밭)라고 가정하고 추론을 이어 가 모순이 생기면, 그 반대가 답이에요.' },
};

export interface Step {
  tech: TechId;
  level: 1 | 2 | 3 | 4;
  tents: number[];
  grass: number[];
  units: number[];
  cells: number[];
  look: string;
  why: string;
}

const mk = (tech: TechId, p: Omit<Step, 'tech' | 'level'>): Step => ({ tech, level: TECH[tech].level, ...p });

interface Sum {
  tents: number[];
  unk: number[][];
}

function summarize(g: Geo, cells: number[]): Sum {
  const tents = new Array(2 * g.n).fill(0);
  const unk: number[][] = Array.from({ length: 2 * g.n }, () => []);
  for (let i = 0; i < g.N; i++) {
    if (cells[i] === TENT) for (const u of g.unitsOf[i]) tents[u]++;
    else if (cells[i] === UNK) for (const u of g.unitsOf[i]) unk[u].push(i);
  }
  return { tents, unk };
}

/** 줄 위에서 이어진 빈칸 토막들 (cells 는 줄 순서대로 정렬된 빈칸) */
function segments(g: Geo, u: number, cells: number[]): number[][] {
  const step = u < g.n ? 1 : g.n;
  const segs: number[][] = [];
  for (const c of cells) {
    const last = segs[segs.length - 1];
    if (last && c - last[last.length - 1] === step) last.push(c);
    else segs.push([c]);
  }
  return segs;
}
const capacity = (segs: number[][]) => segs.reduce((a, s) => a + Math.ceil(s.length / 2), 0);

// ── P1 ──────────────────────────────────────────
function tFar(g: Geo, cells: number[]): Step | null {
  for (let r = 0; r < g.n; r++) {
    const far = g.units[r].filter((i) => cells[i] === UNK && !g.treeAdj[i].length);
    if (!far.length) continue;
    return mk('tn-far', {
      tents: [], grass: far, units: [r], cells: far,
      look: `${r + 1}행에서 옆에 나무가 없는 칸을 보세요.`,
      why: `텐트는 나무 바로 옆(위·아래·왼쪽·오른쪽)에만 놓을 수 있어요. ${josa(cellList(g.n, far), '은', '는')} 옆에 나무가 없어서 풀밭이에요.`,
    });
  }
  return null;
}

function tNeighbor(g: Geo, cells: number[]): Step | null {
  for (let i = 0; i < g.N; i++) {
    if (cells[i] !== TENT) continue;
    const d = g.nbrs[i].filter((j) => cells[j] === UNK);
    if (!d.length) continue;
    const nm = cellName(g.n, i);
    return mk('tn-neighbor', {
      tents: [], grass: d, units: [], cells: [i],
      look: `${nm} 텐트 둘레를 보세요.`,
      why: `텐트끼리는 대각선으로도 붙을 수 없어요. ${nm} 텐트를 둘러싼 칸(${cellList(g.n, d)})은 풀밭이에요.`,
    });
  }
  return null;
}

function tFull(g: Geo, _cells: number[], s: Sum): Step | null {
  for (let u = 0; u < 2 * g.n; u++) {
    if (s.tents[u] !== g.clue[u] || !s.unk[u].length) continue;
    const un = unitName(g, u);
    return mk('tn-full', {
      tents: [], grass: s.unk[u], units: [u], cells: [],
      look: `${josa(un, '을', '를')} 보세요.`,
      why: g.clue[u] === 0
        ? `${un}의 숫자가 0이라 이 줄에는 텐트가 없어요. 빈칸은 모두 풀밭이에요.`
        : `${un}에는 텐트 ${g.clue[u]}개를 이미 다 놓았어요. 나머지 칸(${cellList(g.n, s.unk[u])})은 풀밭이에요.`,
    });
  }
  return null;
}

function tExact(g: Geo, _cells: number[], s: Sum): Step | null {
  for (let u = 0; u < 2 * g.n; u++) {
    const need = g.clue[u] - s.tents[u];
    if (need <= 0 || s.unk[u].length !== need) continue;
    const un = unitName(g, u);
    return mk('tn-exact', {
      tents: s.unk[u], grass: [], units: [u], cells: [],
      look: `${josa(un, '을', '를')} 보세요.`,
      why: `${un}에는 텐트가 ${need}개 ${s.tents[u] ? '더 ' : ''}필요한데 남은 빈칸이 ${cellList(g.n, s.unk[u])}뿐이에요. 그래서 ${need > 1 ? '모두' : '이 칸이'} 텐트예요.`,
    });
  }
  return null;
}

function tLonely(g: Geo, cells: number[]): Step | null {
  for (const t of g.trees) {
    const open = g.orth[t].filter((j) => cells[j] === UNK || cells[j] === TENT);
    if (open.length !== 1 || cells[open[0]] !== UNK) continue;
    const c = open[0];
    return mk('tn-lonely', {
      tents: [c], grass: [], units: [], cells: [t],
      look: `${josa(treeName(g.n, t), '을', '를')} 보세요.`,
      why: `${treeName(g.n, t)} 옆(위·아래·왼쪽·오른쪽)에서 텐트를 둘 수 있는 칸은 ${cellName(g.n, c)}뿐이에요. 그래서 여기에 텐트가 들어가요.`,
    });
  }
  return null;
}

// ── P2 ──────────────────────────────────────────
function tSlots(g: Geo, cells: number[], s: Sum): Step | null {
  const { n } = g;
  for (let u = 0; u < 2 * n; u++) {
    const need = g.clue[u] - s.tents[u];
    if (need <= 0 || !s.unk[u].length) continue;
    const segs = segments(g, u, s.unk[u]);
    if (capacity(segs) !== need) continue;
    const tents: number[] = [];
    const grass = new Set<number>();
    const isRow = u < n;
    for (const seg of segs) {
      if (seg.length % 2 === 1) {
        seg.forEach((c, k) => (k % 2 === 0 ? tents.push(c) : grass.add(c)));
      } else {
        // 두 칸씩 짝마다 텐트 하나: 두 칸 모두와 닿는 옆 줄의 칸은 풀밭
        for (let k = 0; k < seg.length; k += 2) {
          const a = seg[k], b = seg[k + 1];
          for (const side of [-1, 1]) {
            for (const x of [a, b]) {
              const r = Math.floor(x / n) + (isRow ? side : 0), c = (x % n) + (isRow ? 0 : side);
              if (r < 0 || r >= n || c < 0 || c >= n) continue;
              const j = r * n + c;
              if (cells[j] === UNK) grass.add(j);
            }
          }
        }
      }
    }
    if (!tents.length && !grass.size) continue;
    const un = unitName(g, u);
    const segText = segs.map((sg) => `${sg.length}칸`).join('·');
    const gr = [...grass].sort((a, b) => a - b);
    const res = [
      tents.length ? `${josa(cellList(n, tents), '은', '는')} 텐트` : '',
      gr.length ? `${josa(cellList(n, gr), '은', '는')} 풀밭` : '',
    ].filter(Boolean).join(', ');
    return mk('tn-slots', {
      tents, grass: gr, units: [u], cells: s.unk[u],
      look: `${josa(un, '을', '를')} 보세요. 빈칸이 몇 토막으로 나뉘는지 세어 보세요.`,
      why: `${un}에는 텐트가 ${need}개 더 필요해요. 빈칸 토막은 ${segText}이고, 텐트끼리 붙을 수 없어서 토막마다 (길이+1)÷2개까지만 들어가므로 최대 ${need}개예요. 꽉 채워야 하니 홀수 토막은 한 칸 걸러 텐트, 짝수 토막은 두 칸마다 텐트 하나예요. 그래서 ${josa(res, '이에요', '예요')}.`,
    });
  }
  return null;
}

function tBlock(g: Geo, cells: number[], s: Sum): Step | null {
  const { n } = g;
  for (let x = 0; x < g.N; x++) {
    if (cells[x] !== UNK) continue;
    const removed = new Set(g.nbrs[x].filter((j) => cells[j] === UNK));
    removed.add(x);
    const xn = cellName(n, x);
    const r0 = Math.floor(x / n), c0 = x % n;
    const units: number[] = [];
    for (let r = r0 - 1; r <= r0 + 1; r++) if (r >= 0 && r < n) units.push(r);
    for (let c = c0 - 1; c <= c0 + 1; c++) if (c >= 0 && c < n) units.push(n + c);
    for (const u of units) {
      const own = g.unitsOf[x].includes(u);
      const need = g.clue[u] - s.tents[u] - (own ? 1 : 0);
      const left = s.unk[u].filter((c) => !removed.has(c));
      if (need < 0 || capacity(segments(g, u, left)) < need) {
        const un = unitName(g, u);
        return mk('tn-block', {
          tents: [], grass: [x], units: [u], cells: [x],
          look: `${josa(un, '을', '를')} 보세요. 이 근처에 텐트를 둘 수 없는 칸이 있어요.`,
          why: `${xn}에 텐트를 두면 둘레 8칸이 모두 풀밭이 되어 ${un}에 텐트 ${need}개를 더 놓을 자리가 모자라요. 그래서 ${josa(xn, '은', '는')} 풀밭이에요.`,
        });
      }
    }
    for (const t of g.trees) {
      if (g.orth[t].includes(x)) continue;
      if (g.orth[t].some((j) => cells[j] === TENT)) continue;
      const open = g.orth[t].filter((j) => cells[j] === UNK);
      if (!open.length || open.some((j) => !removed.has(j))) continue;
      const tn = treeName(n, t);
      return mk('tn-block', {
        tents: [], grass: [x], units: [], cells: [x, t],
        look: `${josa(tn, '을', '를')} 보세요. 이 나무의 텐트 자리를 막는 칸이 있어요.`,
        why: `${xn}에 텐트를 두면 둘레 8칸이 풀밭이 되어 ${tn} 옆에 텐트를 둘 자리가 하나도 남지 않아요. 그래서 ${josa(xn, '은', '는')} 풀밭이에요.`,
      });
    }
  }
  return null;
}

// ── P3: 짝짓기 ───────────────────────────────────
/** 확실한 짝: 나무 → 텐트 */
function forcedPairs(g: Geo, cells: number[]): Map<number, number> {
  const pair = new Map<number, number>();
  const tentUsed = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < g.N; i++) {
      if (cells[i] !== TENT || tentUsed.has(i)) continue;
      const ts = g.treeAdj[i].filter((t) => !pair.has(t));
      if (ts.length === 1) { pair.set(ts[0], i); tentUsed.add(i); changed = true; }
    }
    for (const t of g.trees) {
      if (pair.has(t)) continue;
      const open = g.orth[t].filter((j) => cells[j] === UNK || (cells[j] === TENT && !tentUsed.has(j)));
      if (open.length === 1 && cells[open[0]] === TENT) { pair.set(t, open[0]); tentUsed.add(open[0]); changed = true; }
    }
  }
  return pair;
}

function tPair(g: Geo, cells: number[]): Step | null {
  const { n } = g;
  const pair = forcedPairs(g, cells);
  for (let x = 0; x < g.N; x++) {
    if (cells[x] !== UNK || !g.treeAdj[x].length) continue;
    if (!g.treeAdj[x].every((t) => pair.has(t))) continue;
    const trees = g.treeAdj[x];
    // 같은 나무들에만 붙은 다른 빈칸도 함께
    const grass = [];
    for (let y = 0; y < g.N; y++) {
      if (cells[y] === UNK && g.treeAdj[y].length && g.treeAdj[y].every((t) => trees.includes(t))) grass.push(y);
    }
    const pairText = trees.map((t) => `${treeName(n, t)}는 ${cellName(n, pair.get(t)!)} 텐트`).join(', ');
    return mk('tn-pair', {
      tents: [], grass, units: [], cells: [...trees, ...trees.map((t) => pair.get(t)!)],
      look: `${josa(treeList(n, trees), '과', '와')} 그 옆 텐트를 보세요.`,
      why: `나무와 텐트는 1:1로 짝을 지어요. ${pairText}와 짝이 정해졌어요(그 텐트 옆에 짝이 될 다른 나무가 없거나, 나무 옆에 다른 자리가 없어요). 그래서 이 나무 옆에만 붙은 ${josa(cellList(n, grass), '은', '는')} 풀밭이에요.`,
    });
  }
  return null;
}

export interface MatchFail {
  kind: 'tree' | 'tent';
  /** 모자란 쪽 (나무들 또는 텐트들) */
  side: number[];
  /** 그 쪽이 쓸 수 있는 상대 */
  other: number[];
}

/** 나무를 모두, 텐트를 모두 1:1로 짝지을 수 있는가 (실패하면 홀 조건 위반 묶음) */
export function matchFail(g: Geo, cells: number[]): MatchFail | null {
  const candOf = (t: number) => g.orth[t].filter((j) => cells[j] === UNK || cells[j] === TENT);
  const r1 = hall(g.trees, candOf);
  if (r1) return { kind: 'tree', side: r1.side, other: r1.other };
  const tents: number[] = [];
  for (let i = 0; i < g.N; i++) if (cells[i] === TENT) tents.push(i);
  const r2 = hall(tents, (c) => g.treeAdj[c]);
  if (r2) return { kind: 'tent', side: r2.side, other: r2.other };
  return null;
}

/** left 를 모두 짝지을 수 있으면 null, 아니면 이웃이 모자란 묶음 */
function hall(left: number[], adjOf: (x: number) => number[]): { side: number[]; other: number[] } | null {
  const matchR = new Map<number, number>();
  const adj = new Map(left.map((x) => [x, adjOf(x)]));
  const tryAug = (x: number, seen: Set<number>): boolean => {
    for (const y of adj.get(x)!) {
      if (seen.has(y)) continue;
      seen.add(y);
      const cur = matchR.get(y);
      if (cur === undefined || tryAug(cur, seen)) { matchR.set(y, x); return true; }
    }
    return false;
  };
  for (const x of left) {
    if (tryAug(x, new Set())) continue;
    // 교대 경로로 닿는 왼쪽 묶음 S 와 그 이웃 N(S): |N(S)| < |S|
    const S = new Set([x]);
    const NS = new Set<number>();
    const q = [x];
    while (q.length) {
      const a = q.shift()!;
      for (const y of adj.get(a)!) {
        if (NS.has(y)) continue;
        NS.add(y);
        const m = matchR.get(y);
        if (m !== undefined && !S.has(m)) { S.add(m); q.push(m); }
      }
    }
    return { side: [...S].sort((a, b) => a - b), other: [...NS].sort((a, b) => a - b) };
  }
  return null;
}

function matchText(g: Geo, f: MatchFail): string {
  const { n } = g;
  if (f.kind === 'tree') {
    return f.other.length
      ? `${treeList(n, f.side)} 옆에 텐트를 둘 수 있는 칸이 ${f.other.length}칸(${cellList(n, f.other)})뿐이라 모자라요`
      : `${treeList(n, f.side)} 옆에 텐트를 둘 칸이 하나도 없어요`;
  }
  const tents = f.side.length === 1 ? `${cellName(n, f.side[0])} 텐트` : `텐트 ${f.side.length}개(${cellList(n, f.side)})`;
  return f.other.length
    ? `${josa(tents, '이', '가')} 짝지을 수 있는 나무가 ${f.other.length}그루뿐이라 모자라요`
    : `${josa(tents, '이', '가')} 짝지을 나무가 없어요`;
}

function tMatch(g: Geo, cells: number[]): Step | null {
  const { n } = g;
  for (let x = 0; x < g.N; x++) {
    if (cells[x] !== UNK || !g.treeAdj[x].length) continue;
    for (const asTent of [true, false]) {
      const trial = cells.slice();
      trial[x] = asTent ? TENT : GRASS;
      const f = matchFail(g, trial);
      if (!f) continue;
      const xn = cellName(n, x);
      const marks = f.kind === 'tree' ? [...f.side, ...f.other] : [...f.side.filter((c) => c !== x), ...f.other];
      return mk('tn-match', {
        tents: asTent ? [] : [x], grass: asTent ? [x] : [], units: [], cells: [x, ...marks],
        look: `${josa(xn, '과', '와')} 주변 나무들의 짝을 생각해 보세요.`,
        why: `나무와 텐트는 1:1로 짝을 지어요. ${asTent ? `${xn}에 텐트를 두면` : `${josa(xn, '을', '를')} 풀밭으로 두면`} ${matchText(g, f)}. 그래서 ${asTent ? `${josa(xn, '은', '는')} 풀밭이에요` : `${xn}에 텐트가 들어가요`}.`,
      });
    }
  }
  return null;
}

// ── 모순 검사 · 전파 ──────────────────────────────
export interface Broken { unit?: number; tree?: number; cells?: number[]; match?: MatchFail }

export function broken(g: Geo, cells: number[], s = summarize(g, cells)): Broken | null {
  for (let i = 0; i < g.N; i++) {
    if (cells[i] !== TENT) continue;
    for (const j of g.nbrs[i]) if (j > i && cells[j] === TENT) return { cells: [i, j] };
  }
  for (let u = 0; u < 2 * g.n; u++) {
    const need = g.clue[u] - s.tents[u];
    if (need < 0 || capacity(segments(g, u, s.unk[u])) < need) return { unit: u };
  }
  for (const t of g.trees) if (!g.orth[t].some((j) => cells[j] === UNK || cells[j] === TENT)) return { tree: t };
  const m = matchFail(g, cells);
  return m ? { match: m } : null;
}

type Tech = (g: Geo, cells: number[], s: Sum) => Step | null;
const LEVELS: Tech[][] = [
  [tFar, tNeighbor, tFull, tExact, tLonely],
  [tSlots, tBlock],
  [tPair, tMatch],
];

export function applyStep(cells: number[], st: Step): void {
  for (const c of st.tents) cells[c] = TENT;
  for (const c of st.grass) cells[c] = GRASS;
}

function propagate(g: Geo, cells: number[], maxLevel: number): Broken | null {
  for (let iter = 0; iter < 600; iter++) {
    const s = summarize(g, cells);
    const b = broken(g, cells, s);
    if (b) return b;
    let step: Step | null = null;
    for (let L = 0; L < maxLevel && !step; L++) for (const t of LEVELS[L]) { step = t(g, cells, s); if (step) break; }
    if (!step) return null;
    for (const c of step.tents) if (cells[c] !== UNK && cells[c] !== TENT) return { cells: [c] };
    for (const c of step.grass) if (cells[c] === TENT) return { cells: [c] };
    applyStep(cells, step);
  }
  return null;
}

function brokenText(g: Geo, b: Broken): string {
  const { n } = g;
  if (b.unit !== undefined) return `${unitName(g, b.unit)}의 텐트 수를 맞출 수 없게 돼요`;
  if (b.tree !== undefined) return `${treeName(n, b.tree)} 옆에 텐트를 둘 자리가 없어져요`;
  if (b.match) return matchText(g, b.match);
  return '텐트끼리 붙게 돼요';
}

function tAssume(g: Geo, cells: number[]): Step | null {
  const { n } = g;
  const unk: number[] = [];
  for (let i = 0; i < g.N; i++) if (cells[i] === UNK) unk.push(i);
  for (const maxLevel of [2, 3]) {
    for (const asTent of [true, false]) {
      for (const x of unk) {
        const trial = cells.slice();
        trial[x] = asTent ? TENT : GRASS;
        const b = propagate(g, trial, maxLevel);
        if (!b) continue;
        const xn = cellName(n, x);
        return mk('tn-assume', {
          tents: asTent ? [] : [x], grass: asTent ? [x] : [], units: b.unit !== undefined ? [b.unit] : [], cells: [x],
          look: `${josa(xn, '을', '를')} 보세요. 여기에 텐트가 ${asTent ? '있다' : '없다'}고 가정해 보세요.`,
          why: `${xn}에 텐트가 ${asTent ? '있다' : '없다'}고 가정하고 추론을 이어 가면 ${brokenText(g, b)}(모순). 그래서 ${asTent ? `${josa(xn, '은', '는')} 풀밭이에요` : `${xn}에 텐트가 들어가요`}.`,
        });
      }
    }
  }
  return null;
}

/** 기법 하나만 시험 (테스트용) */
export function techStep(id: TechId, p: TnPuzzle, cells: number[]): Step | null {
  const g = geoOf(p);
  const s = summarize(g, cells);
  const table: Record<TechId, () => Step | null> = {
    'tn-far': () => tFar(g, cells),
    'tn-neighbor': () => tNeighbor(g, cells),
    'tn-full': () => tFull(g, cells, s),
    'tn-exact': () => tExact(g, cells, s),
    'tn-lonely': () => tLonely(g, cells),
    'tn-slots': () => tSlots(g, cells, s),
    'tn-block': () => tBlock(g, cells, s),
    'tn-pair': () => tPair(g, cells),
    'tn-match': () => tMatch(g, cells),
    'tn-assume': () => tAssume(g, cells),
  };
  return table[id]();
}

export function nextStep(g: Geo, cells: number[], maxLevel = 4): Step | null {
  const s = summarize(g, cells);
  for (let L = 0; L < Math.min(3, maxLevel); L++) {
    for (const t of LEVELS[L]) {
      const st = t(g, cells, s);
      if (st) return st;
    }
  }
  return maxLevel >= 4 ? tAssume(g, cells) : null;
}

export function emptyCells(g: Geo): number[] {
  return Array.from({ length: g.N }, (_, i) => (g.isTree[i] ? TREE : UNK));
}

export function logicSolve(p: TnPuzzle, maxLevel = 4): { solved: boolean; steps: Step[]; cells: number[] } {
  const g = geoOf(p);
  const cells = emptyCells(g);
  const steps: Step[] = [];
  for (let iter = 0; iter < g.N * 4; iter++) {
    if (!cells.includes(UNK)) break;
    const st = nextStep(g, cells, maxLevel);
    if (!st) break;
    steps.push(st);
    applyStep(cells, st);
  }
  return { solved: !cells.includes(UNK) && !broken(g, cells), steps, cells };
}

// ── 해 개수 (완전 탐색) ────────────────────────────
export function findSolutions(p: TnPuzzle, limit: number): string[] {
  const g = geoOf(p);
  const { n } = g;
  const cand: number[] = new Array(n).fill(0);
  for (let i = 0; i < g.N; i++) if (!g.isTree[i] && g.treeAdj[i].length) cand[Math.floor(i / n)] |= 1 << (i % n);
  const popc = (m: number) => { let c = 0; for (let x = m; x; x &= x - 1) c++; return c; };
  const combos: number[][] = [];
  for (let r = 0; r < n; r++) {
    const list: number[] = [];
    const full = cand[r];
    for (let m = full; ; m = (m - 1) & full) {
      if (!(m & (m << 1)) && popc(m) === p.rows[r]) list.push(m);
      if (m === 0) break;
    }
    combos.push(list);
  }
  const treesInRow: number[][] = Array.from({ length: n }, () => []);
  for (const t of g.trees) treesInRow[Math.floor(t / n)].push(t % n);
  const colCnt = new Array(n).fill(0);
  const rows: number[] = [];
  const out: string[] = [];
  /** 행 tr 의 나무가 모두 옆 텐트를 가졌는가 (tr-1, tr, tr+1 행이 정해진 뒤) */
  const treesOk = (tr: number) => {
    for (const c of treesInRow[tr]) {
      const bit = 1 << c;
      const up = tr > 0 ? rows[tr - 1] & bit : 0;
      const down = tr + 1 < n ? rows[tr + 1] & bit : 0;
      const side = rows[tr] & ((bit << 1) | (bit >> 1));
      if (!up && !down && !side) return false;
    }
    return true;
  };
  const dfs = (r: number, prev: number) => {
    if (out.length >= limit) return;
    if (r === n) {
      if (!colCnt.every((x, c) => x === p.cols[c]) || !treesOk(n - 1)) return;
      const cells = new Array(g.N).fill(GRASS);
      for (const t of g.trees) cells[t] = TREE;
      rows.forEach((m, rr) => { for (let c = 0; c < n; c++) if (m & (1 << c)) cells[rr * n + c] = TENT; });
      if (matchFail(g, cells)) return;
      out.push(cells.map((v) => (v === TENT ? '1' : '0')).join(''));
      return;
    }
    const block = prev | (prev << 1) | (prev >> 1);
    const rem = n - 1 - r;
    for (const m of combos[r]) {
      if (m & block) continue;
      let ok = true;
      for (let c = 0; c < n && ok; c++) if (m & (1 << c) && colCnt[c] >= p.cols[c]) ok = false;
      if (!ok) continue;
      for (let c = 0; c < n; c++) if (m & (1 << c)) colCnt[c]++;
      let feas = true;
      for (let c = 0; c < n && feas; c++) {
        const max = m & (1 << c) ? Math.floor(rem / 2) : Math.ceil(rem / 2);
        if (p.cols[c] - colCnt[c] > max) feas = false;
      }
      rows.push(m);
      if (feas && (r === 0 || treesOk(r - 1))) dfs(r + 1, m);
      rows.pop();
      for (let c = 0; c < n; c++) if (m & (1 << c)) colCnt[c]--;
      if (out.length >= limit) return;
    }
  };
  dfs(0, 0);
  return out;
}

export function wellFormed(p: TnPuzzle): boolean {
  if (!p || !Number.isInteger(p.n) || p.n < 4 || p.n > 16) return false;
  const N = p.n * p.n;
  if (!Array.isArray(p.trees) || !p.trees.every((t) => Number.isInteger(t) && t >= 0 && t < N)) return false;
  if (new Set(p.trees).size !== p.trees.length) return false;
  if (!Array.isArray(p.rows) || !Array.isArray(p.cols) || p.rows.length !== p.n || p.cols.length !== p.n) return false;
  if (![...p.rows, ...p.cols].every((x) => Number.isInteger(x) && x >= 0 && x <= p.n)) return false;
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  return sum(p.rows) === p.trees.length && sum(p.cols) === p.trees.length;
}

export function checkSolution(p: TnPuzzle, s: string): boolean {
  if (typeof s !== 'string' || s.length !== p.n * p.n || !/^[01]+$/.test(s)) return false;
  const g = geoOf(p);
  if (g.trees.some((t) => s[t] === '1')) return false;
  const cells = [...s].map((ch, i) => (g.isTree[i] ? TREE : ch === '1' ? TENT : GRASS));
  const sum = summarize(g, cells);
  if (sum.tents.some((x, u) => x !== g.clue[u])) return false;
  return !broken(g, cells, sum);
}
