/**
 * 슬라이딩 퍼즐 논리. 판 = 길이 size² 배열 (0 = 빈칸), 목표 = 1,2,…,size²−1, 빈칸은 오른쪽 아래.
 * 최적 풀이: IDA* + (맨해튼 거리 + 선형 충돌) 휴리스틱 (허용적이므로 찾은 길이가 곧 최소).
 * 경로는 "옮긴 타일 번호" 목록으로 나타낸다.
 */

export const goalOf = (size: number) => [...Array.from({ length: size * size - 1 }, (_, i) => i + 1), 0];

export const isGoal = (tiles: readonly number[]) => tiles.every((t, i) => (i === tiles.length - 1 ? t === 0 : t === i + 1));

export function isPermutation(tiles: readonly number[], size: number): boolean {
  const N = size * size;
  if (!Array.isArray(tiles) || tiles.length !== N) return false;
  const seen = new Array(N).fill(false);
  for (const t of tiles) {
    if (!Number.isInteger(t) || t < 0 || t >= N || seen[t]) return false;
    seen[t] = true;
  }
  return true;
}

/** 목표로 갈 수 있는 배치인가 (반전 수 홀짝 판정) */
export function isSolvable(tiles: readonly number[], size: number): boolean {
  let inv = 0;
  const arr = tiles.filter((t) => t !== 0);
  for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) if (arr[i] > arr[j]) inv++;
  if (size % 2 === 1) return inv % 2 === 0;
  const blankRowFromBottom = size - Math.floor(tiles.indexOf(0) / size);
  return (inv + blankRowFromBottom) % 2 === 1;
}

/** 빈칸과 같은 줄에 있는 칸을 누르면 그 사이 타일이 한꺼번에 밀린다. 옮겨진 타일 번호(빈칸 가까운 것부터)를 돌려준다 */
export function slideFrom(tiles: readonly number[], size: number, cell: number): { tiles: number[]; moved: number[] } | null {
  const b = tiles.indexOf(0);
  if (cell < 0 || cell >= tiles.length || cell === b) return null;
  const br = Math.floor(b / size), bc = b % size, cr = Math.floor(cell / size), cc = cell % size;
  let step: number;
  if (br === cr) step = cc > bc ? 1 : -1;
  else if (bc === cc) step = cr > br ? size : -size;
  else return null;
  const next = tiles.slice();
  const moved: number[] = [];
  let blank = b;
  while (blank !== cell) {
    const from = blank + step;
    moved.push(next[from]);
    next[blank] = next[from];
    next[from] = 0;
    blank = from;
  }
  return { tiles: next, moved };
}

/** 타일 번호 하나를 (빈칸 옆이면) 옮긴다 */
export function moveTile(tiles: readonly number[], size: number, tile: number): number[] | null {
  const at = tiles.indexOf(tile);
  const b = tiles.indexOf(0);
  if (at < 0 || tile === 0) return null;
  const d = Math.abs(at - b);
  const sameRow = Math.floor(at / size) === Math.floor(b / size);
  if (!((d === 1 && sameRow) || d === size)) return null;
  const next = tiles.slice();
  next[b] = tile;
  next[at] = 0;
  return next;
}

// ── 휴리스틱 ──────────────────────────────────────────

function lineConflict(goalIdx: number[]): number {
  // 같은 줄에 목표가 있는 타일들의 목표 위치 순서 → (개수 − 최장 증가 부분열) × 2
  const n = goalIdx.length;
  if (n < 2) return 0;
  const lis = new Array(n).fill(1);
  let best = 1;
  for (let i = 1; i < n; i++) {
    for (let j = 0; j < i; j++) if (goalIdx[j] < goalIdx[i] && lis[j] + 1 > lis[i]) lis[i] = lis[j] + 1;
    if (lis[i] > best) best = lis[i];
  }
  return 2 * (n - best);
}

export function heuristic(tiles: ArrayLike<number>, size: number): number {
  let h = 0;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (!t) continue;
    h += Math.abs(Math.floor(i / size) - Math.floor((t - 1) / size)) + Math.abs((i % size) - ((t - 1) % size));
  }
  for (let r = 0; r < size; r++) h += rowLC(tiles, size, r);
  for (let c = 0; c < size; c++) h += colLC(tiles, size, c);
  return h;
}

function rowLC(s: ArrayLike<number>, size: number, r: number): number {
  const g: number[] = [];
  for (let c = 0; c < size; c++) {
    const t = s[r * size + c];
    if (t && Math.floor((t - 1) / size) === r) g.push((t - 1) % size);
  }
  return lineConflict(g);
}
function colLC(s: ArrayLike<number>, size: number, c: number): number {
  const g: number[] = [];
  for (let r = 0; r < size; r++) {
    const t = s[r * size + c];
    if (t && (t - 1) % size === c) g.push(Math.floor((t - 1) / size));
  }
  return lineConflict(g);
}

// ── IDA* ──────────────────────────────────────────────

export interface SolveResult {
  /** 옮길 타일 번호 순서 (최소 길이) */
  path: number[];
  nodes: number;
}

/** 최적 풀이. 노드 예산을 넘기면 null */
export function idaStar(start: readonly number[], size: number, maxNodes = 50_000_000): SolveResult | null {
  const s = Int8Array.from(start);
  let blank = s.indexOf(0);
  const N = size * size;
  const gr = new Int8Array(N), gc = new Int8Array(N);
  for (let t = 1; t < N; t++) { gr[t] = Math.floor((t - 1) / size); gc[t] = (t - 1) % size; }
  let md = 0;
  for (let i = 0; i < N; i++) {
    const t = s[i];
    if (t) md += Math.abs(Math.floor(i / size) - gr[t]) + Math.abs((i % size) - gc[t]);
  }
  const rl = new Int32Array(size), cl = new Int32Array(size);
  let lc = 0;
  for (let k = 0; k < size; k++) { rl[k] = rowLC(s, size, k); cl[k] = colLC(s, size, k); lc += rl[k] + cl[k]; }
  if (md === 0) return { path: [], nodes: 0 };

  const path: number[] = [];
  let nodes = 0;
  let aborted = false;
  const FOUND = -1;
  // 빈칸 이동: 0 위, 1 아래, 2 왼쪽, 3 오른쪽 (반대 = d ^ 1)
  const dr = [-1, 1, 0, 0], dc = [0, 0, -1, 1];

  const dfs = (g: number, prev: number, bound: number): number => {
    const h = md + lc;
    const f = g + h;
    if (f > bound) return f;
    if (md === 0) return FOUND;
    if (++nodes > maxNodes) { aborted = true; return Infinity; }
    let min = Infinity;
    const br = Math.floor(blank / size), bc = blank % size;
    for (let d = 0; d < 4; d++) {
      if (prev >= 0 && d === (prev ^ 1)) continue;
      const nr = br + dr[d], nc = bc + dc[d];
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const target = nr * size + nc;
      const t = s[target];
      // 타일 t: target → blank
      const before = Math.abs(nr - gr[t]) + Math.abs(nc - gc[t]);
      const after = Math.abs(br - gr[t]) + Math.abs(bc - gc[t]);
      s[blank] = t; s[target] = 0;
      md += after - before;
      let o1 = 0, o2 = 0;
      const vertical = d < 2;
      if (vertical) {
        o1 = rl[nr]; o2 = rl[br];
        rl[nr] = rowLC(s, size, nr); rl[br] = rowLC(s, size, br);
        lc += rl[nr] + rl[br] - o1 - o2;
      } else {
        o1 = cl[nc]; o2 = cl[bc];
        cl[nc] = colLC(s, size, nc); cl[bc] = colLC(s, size, bc);
        lc += cl[nc] + cl[bc] - o1 - o2;
      }
      const oldBlank = blank;
      blank = target;
      path.push(t);
      const r = dfs(g + 1, d, bound);
      if (r === FOUND) return FOUND;
      path.pop();
      blank = oldBlank;
      if (vertical) { lc -= rl[nr] + rl[br] - o1 - o2; rl[nr] = o1; rl[br] = o2; }
      else { lc -= cl[nc] + cl[bc] - o1 - o2; cl[nc] = o1; cl[bc] = o2; }
      md -= after - before;
      s[target] = t; s[blank] = 0;
      if (aborted) return Infinity;
      if (r < min) min = r;
    }
    return min;
  };

  let bound = md + lc;
  for (;;) {
    const r = dfs(0, -1, bound);
    if (r === FOUND) return { path: path.slice(), nodes };
    if (aborted || r === Infinity) return null;
    bound = r;
  }
}

/** 빠른 대안: 가중 A* (최적 보장 없음). 노드 예산을 넘기면 null */
export function weightedAStar(start: readonly number[], size: number, w = 2, maxNodes = 150_000): number[] | null {
  interface Node { s: number[]; g: number; f: number; parent: Node | null; tile: number }
  const key = (s: number[]) => s.join(',');
  const open: Node[] = [];
  const push = (n: Node) => {
    open.push(n);
    let i = open.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (open[p].f <= open[i].f) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };
  const pop = (): Node => {
    const top = open[0];
    const last = open.pop()!;
    if (open.length) {
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < open.length && open[l].f < open[m].f) m = l;
        if (r < open.length && open[r].f < open[m].f) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };
  const seen = new Map<string, number>();
  const s0 = start.slice();
  push({ s: s0, g: 0, f: w * heuristic(s0, size), parent: null, tile: 0 });
  seen.set(key(s0), 0);
  let count = 0;
  while (open.length) {
    const n = pop();
    if (isGoal(n.s)) {
      const out: number[] = [];
      for (let x: Node | null = n; x && x.parent; x = x.parent) out.push(x.tile);
      return out.reverse();
    }
    if (++count > maxNodes) return null;
    const b = n.s.indexOf(0);
    for (const nb of neighborsOf(b, size)) {
      const t = n.s[nb];
      const s = n.s.slice();
      s[b] = t; s[nb] = 0;
      const k = key(s);
      const g = n.g + 1;
      const old = seen.get(k);
      if (old !== undefined && old <= g) continue;
      seen.set(k, g);
      push({ s, g, f: g + w * heuristic(s, size), parent: n, tile: t });
    }
  }
  return null;
}

export function neighborsOf(cell: number, size: number): number[] {
  const r = Math.floor(cell / size), c = cell % size;
  const out: number[] = [];
  if (r > 0) out.push(cell - size);
  if (r < size - 1) out.push(cell + size);
  if (c > 0) out.push(cell - 1);
  if (c < size - 1) out.push(cell + 1);
  return out;
}

// 같은 판을 여러 번 검사(유일성·등급·테스트)할 때 다시 풀지 않도록 기억
const cache = new Map<string, number | null>();
/** 최소 이동 수 (예산 초과면 null). 결과는 기억해 둔다 */
export function optimalLength(tiles: readonly number[], size: number): number | null {
  const k = `${size}:${tiles.join(',')}`;
  if (cache.has(k)) return cache.get(k)!;
  const r = idaStar(tiles, size);
  const v = r ? r.path.length : null;
  cache.set(k, v);
  return v;
}

/** 방향 화살표 (타일이 움직이는 방향) */
export function arrowOf(tiles: readonly number[], size: number, tile: number): string {
  const at = tiles.indexOf(tile);
  const b = tiles.indexOf(0);
  if (b === at - size) return '↑';
  if (b === at + size) return '↓';
  if (b === at - 1) return '←';
  return '→';
}
