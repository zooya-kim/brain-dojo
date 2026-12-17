/**
 * 스타 배틀 생성:
 *   1) 무작위 정답(행·열마다 별 k개, 서로 닿지 않음)을 먼저 만든다.
 *   2) 별(★2는 가까운 별 두 개를 잇는 길)을 씨앗으로 영역을 키운다 — 작은 영역을 먼저, 이웃이 많은 칸을 먼저 붙여 둥근 모양.
 *   3) 다른 해가 있으면 그 해에만 있는 별 칸을 옆 영역으로 옮겨 그 해를 없앤다(정답은 그대로 유지). 유일해질 때까지 반복.
 *   4) 사람 기법 솔버로 등급을 매겨 라운드와 맞는 것만 남긴다.
 */
import { josa } from '../../../core/korean';
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { gradeTrace } from './kind';
import { findSolutions, logicSolve, TECH, UNK, wellFormed } from './logic';
import type { SbPuzzle } from './types';

export const SPEC: Record<Round, { n: number; k: number }> = {
  1: { n: 6, k: 1 },
  2: { n: 8, k: 1 },
  3: { n: 10, k: 2 },
  4: { n: 10, k: 2 },
};

/** R4 에서 허용하는 가정·모순 횟수 상한 */
export const MAX_ASSUME = 8;

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function randomSolution(n: number, k: number, rng: Rng): number[] | null {
  const masks: number[] = [];
  for (let m = 0; m < 1 << n; m++) {
    if (m & (m << 1)) continue;
    let pc = 0;
    for (let x = m; x; x &= x - 1) pc++;
    if (pc === k) masks.push(m);
  }
  const col = new Array(n).fill(0);
  const rows: number[] = [];
  let budget = 20000;
  const dfs = (r: number, prev: number): boolean => {
    if (budget-- < 0) return false;
    if (r === n) return col.every((x) => x === k);
    const block = prev | (prev << 1) | (prev >> 1);
    const rem = n - 1 - r;
    for (const m of rng.shuffle(masks.slice())) {
      if (m & block) continue;
      let ok = true;
      for (let c = 0; c < n; c++) if (m & (1 << c) && col[c] >= k) ok = false;
      if (!ok) continue;
      for (let c = 0; c < n; c++) if (m & (1 << c)) col[c]++;
      let feas = true;
      for (let c = 0; c < n; c++) if (k - col[c] > (m & (1 << c) ? Math.floor(rem / 2) : Math.ceil(rem / 2))) feas = false;
      if (feas) {
        rows.push(m);
        if (dfs(r + 1, m)) return true;
        rows.pop();
      }
      for (let c = 0; c < n; c++) if (m & (1 << c)) col[c]--;
    }
    return false;
  };
  if (!dfs(0, 0)) return null;
  const stars: number[] = [];
  rows.forEach((m, r) => { for (let c = 0; c < n; c++) if (m & (1 << c)) stars.push(r * n + c); });
  return stars;
}

function neighbors4(n: number, i: number): number[] {
  const r = Math.floor(i / n), c = i % n;
  const out: number[] = [];
  for (const [dr, dc] of ORTHO) {
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
  }
  return out;
}

/** 정답 별을 씨앗으로 영역 키우기. 실패하면 null */
function seedPairs(n: number, stars: number[], rng: Rng): number[] | null {
  const reg = new Array(n * n).fill(-1);
  const isStar = new Set(stars);
  const dist = (a: number, b: number) => Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs((a % n) - (b % n));
  const left = rng.shuffle(stars.slice());
  let g = 0;
  while (left.length) {
    // 짝이 될 후보가 가장 적은 별부터
    const partners = (a: number) => left.filter((b) => b !== a && dist(a, b) <= 4);
    let a = left[0];
    let best = Infinity;
    for (const s of left) {
      const p = partners(s).length;
      if (p < best) { best = p; a = s; }
    }
    const cand = partners(a);
    if (!cand.length) return null;
    const minD = Math.min(...cand.map((b) => dist(a, b)));
    const b = rng.pick(cand.filter((x) => dist(a, x) <= minD + 1));
    left.splice(left.indexOf(a), 1);
    left.splice(left.indexOf(b), 1);
    // BFS: 비어 있고 다른 별이 아닌 칸으로만
    const prev = new Map<number, number>([[a, -1]]);
    const q = [a];
    while (q.length && !prev.has(b)) {
      const c = q.shift()!;
      for (const x of rng.shuffle(neighbors4(n, c))) {
        if (prev.has(x)) continue;
        if (x !== b && (reg[x] !== -1 || isStar.has(x))) continue;
        prev.set(x, c);
        q.push(x);
      }
    }
    if (!prev.has(b)) return null;
    for (let c = b; c !== -1; c = prev.get(c)!) reg[c] = g;
    g++;
  }
  return reg;
}

function growRegions(n: number, k: number, stars: number[], rng: Rng): number[] | null {
  let reg = new Array(n * n).fill(-1);
  if (k === 1) {
    rng.shuffle(stars.slice()).forEach((s, g) => { reg[s] = g; });
  } else {
    // 가까운 별끼리 짝짓고 둘을 잇는 최단 길을 영역 씨앗으로
    let seeded: number[] | null = null;
    for (let t = 0; t < 30 && !seeded; t++) seeded = seedPairs(n, stars, rng);
    if (!seeded) return null;
    reg = seeded;
  }
  const size = new Array(n).fill(0);
  for (const g of reg) if (g >= 0) size[g]++;
  let free = reg.filter((g) => g < 0).length;
  while (free > 0) {
    // 영역마다 붙일 수 있는 칸 (빈칸, 별 아님)
    const choices: { g: number; cell: number; w: number }[] = [];
    for (let i = 0; i < n * n; i++) {
      if (reg[i] !== -1) continue;
      const nb = neighbors4(n, i);
      const cnt = new Map<number, number>();
      for (const x of nb) if (reg[x] >= 0) cnt.set(reg[x], (cnt.get(reg[x]) ?? 0) + 1);
      for (const [g, c] of cnt) choices.push({ g, cell: i, w: (c * c) / Math.pow(size[g], 1.6) });
    }
    if (!choices.length) return null;
    const tot = choices.reduce((a, x) => a + x.w, 0);
    let t = rng.next() * tot;
    let pick = choices[choices.length - 1];
    for (const ch of choices) { t -= ch.w; if (t <= 0) { pick = ch; break; } }
    reg[pick.cell] = pick.g;
    size[pick.g]++;
    free--;
  }
  return reg;
}

function connectedWithout(n: number, reg: number[], g: number, skip: number): boolean {
  const cells: number[] = [];
  for (let i = 0; i < reg.length; i++) if (reg[i] === g && i !== skip) cells.push(i);
  if (!cells.length) return false;
  const seen = new Set([cells[0]]);
  const q = [cells[0]];
  while (q.length) {
    const c = q.pop()!;
    for (const x of neighbors4(n, c)) if (x !== skip && reg[x] === g && !seen.has(x)) { seen.add(x); q.push(x); }
  }
  return seen.size === cells.length;
}

/** 다른 해를 하나씩 없애 유일하게 만든다 */
function makeUnique(p: SbPuzzle, sol: string, rng: Rng): boolean {
  const { n } = p;
  for (let iter = 0; iter < 80; iter++) {
    const sols = findSolutions(p, 2);
    if (sols.length === 1) return sols[0] === sol;
    const other = sols.find((s) => s !== sol);
    if (!other) return false;
    const cand: { cell: number; to: number }[] = [];
    for (let i = 0; i < n * n; i++) {
      if (other[i] !== '1' || sol[i] === '1') continue;
      const from = p.regions[i];
      if (!connectedWithout(n, p.regions, from, i)) continue;
      for (const x of neighbors4(n, i)) if (p.regions[x] !== from) cand.push({ cell: i, to: p.regions[x] });
    }
    if (!cand.length) return false;
    const mv = rng.pick(cand);
    p.regions[mv.cell] = mv.to;
  }
  return false;
}

/** 유일해 판 하나 (등급 무관) */
export function build(round: Round, rng: Rng) {
  const { n, k } = SPEC[round];
  const stars = randomSolution(n, k, rng);
  if (!stars) return null;
  const regions = growRegions(n, k, stars, rng);
  if (!regions) return null;
  const sol = Array.from({ length: n * n }, (_, i) => (stars.includes(i) ? '1' : '0')).join('');
  const puzzle: SbPuzzle = { n, k, regions };
  if (!makeUnique(puzzle, sol, rng) || !wellFormed(puzzle)) return null;
  // 영역 크기가 너무 고르지 않으면(한두 칸짜리 등) 버린다
  const size = new Array(n).fill(0);
  for (const g of regions) size[g]++;
  if (Math.min(...size) < (k === 1 ? 2 : 4)) return null;
  return { puzzle, sol };
}

function perimeter(n: number, reg: number[]): number {
  let e = 0;
  for (let i = 0; i < n * n; i++) {
    if (i % n < n - 1 && reg[i] !== reg[i + 1]) e++;
    if (i + n < n * n && reg[i] !== reg[i + n]) e++;
  }
  return e;
}

/**
 * 목표 단계(target)의 기법만으로 풀리도록 영역 경계를 조금씩 옮긴다.
 * 평가값 = target 단계까지의 기법으로 풀다가 막혔을 때 남은 칸 수 (0 이 목표). 유일해·정답은 계속 유지.
 */
function shape(p: SbPuzzle, sol: string, target: number, rng: Rng, iters: number): boolean {
  const { n, k } = p;
  const minSize = k === 1 ? 2 : 4;
  // geoOf 는 퍼즐 객체별로 캐시하므로 매번 복사본으로 푼다
  const rem = () => logicSolve({ ...p, regions: p.regions.slice() }, target).cells.filter((v) => v === UNK).length;
  let cur = rem();
  const per0 = perimeter(n, p.regions);
  const size = new Array(n).fill(0);
  for (const g of p.regions) size[g]++;
  for (let it = 0; it < iters && cur > 0; it++) {
    const c = rng.int(n * n);
    if (sol[c] === '1') continue;
    const from = p.regions[c];
    const tos = neighbors4(n, c).map((x) => p.regions[x]).filter((g) => g !== from);
    if (!tos.length || size[from] <= minSize || !connectedWithout(n, p.regions, from, c)) continue;
    const to = rng.pick(tos);
    p.regions[c] = to;
    let ok = perimeter(n, p.regions) <= per0 * 1.15 && findSolutions(p, 2).length === 1;
    let r = cur;
    if (ok) { r = rem(); ok = r <= cur; }
    if (ok) { cur = r; size[from]--; size[to]++; } else p.regions[c] = from;
  }
  return cur === 0;
}

export const make: Maker = (round, rng) => {
  const b = build(round, rng);
  if (!b) return null;
  const { puzzle, sol } = b;
  const { n, k } = puzzle;
  if (round < 4 && !shape(puzzle, sol, round, rng, round === 3 ? 120 : 80)) return null;
  const tr = logicSolve(puzzle, 4);
  if (!tr.solved) return null;
  const grade = gradeTrace(tr.steps);
  if (grade.tier !== round) return null;
  // R4: 가정이 꼭 필요하되 너무 많지 않게 (사람이 30분 안에)
  if (round === 4 && (grade.techniqueCounts['sb-assume'] ?? 0) > MAX_ASSUME) return null;
  const used = Object.entries(grade.techniqueCounts)
    .sort((a, b) => TECH[b[0] as keyof typeof TECH].level - TECH[a[0] as keyof typeof TECH].level)
    .map(([t, c]) => `${TECH[t as keyof typeof TECH].name} ${c}번`);
  return {
    puzzle,
    solution: sol,
    grade,
    explanation: `${n}×${n} 판, 별 ${k}개씩. 풀이에 쓴 기법: ${used.join(', ')}. 가장 어려운 단계는 ${josa(`'${TECH[grade.hardest as keyof typeof TECH].name}'`, '이에요', '예요')}.`,
    meta: { source: 'generated' },
  };
};
