/**
 * 누리카베 생성:
 *  1) 바다(한 덩어리, 2×2 없음)와 섬을 무작위로 키운다 (2×2 바다를 깨는 칸을 우선).
 *  2) 섬마다 숫자 하나를 무작위 칸에 놓는다.
 *  3) 해가 여러 개면 두 번째 해에서 섬이던 칸 하나를 원래 판에서 섬으로 바꿔(옆 섬을 한 칸 키우거나 1짜리 섬) 다시 센다.
 *  4) 유일해 + 사람 기법 솔버 등급이 라운드와 같을 때만 채택.
 */
import type { Maker, Round } from '../../../core/types';
import type { Rng } from '../../../core/rng';
import { gradeNuri, logicSolve, type Known } from './logic';
import { explain } from './text';
import type { NuriPuzzle } from './types';

export const SPEC: Record<Round, { size: number; maxIsland: number; white: [number, number] }> = {
  1: { size: 6, maxIsland: 5, white: [0.42, 0.5] },
  2: { size: 8, maxIsland: 7, white: [0.4, 0.47] },
  3: { size: 10, maxIsland: 9, white: [0.4, 0.47] },
  4: { size: 12, maxIsland: 10, white: [0.4, 0.47] },
};

export class Layout {
  readonly n: number;
  sea: number[];
  island: number[];
  sizes: number[] = [];
  seaCount: number;
  private nbs: number[][];
  constructor(readonly w: number, readonly h: number, readonly maxIsland: number) {
    this.n = w * h;
    this.sea = new Array(this.n).fill(1);
    this.island = new Array(this.n).fill(-1);
    this.seaCount = this.n;
    this.nbs = Array.from({ length: this.n }, (_, i) => {
      const r = Math.floor(i / w), c = i % w;
      const a: number[] = [];
      if (r > 0) a.push(i - w);
      if (c > 0) a.push(i - 1);
      if (c < w - 1) a.push(i + 1);
      if (r < h - 1) a.push(i + w);
      return a;
    });
  }
  seaOkWithout(x: number): boolean {
    let s = -1;
    for (let i = 0; i < this.n; i++) if (this.sea[i] && i !== x) { s = i; break; }
    if (s < 0) return false;
    const seen = new Uint8Array(this.n);
    seen[s] = 1;
    const q = [s];
    for (let qi = 0; qi < q.length; qi++) for (const y of this.nbs[q[qi]]) if (y !== x && this.sea[y] && !seen[y]) { seen[y] = 1; q.push(y); }
    return q.length === this.seaCount - 1;
  }
  owners(x: number): number[] {
    const ids: number[] = [];
    for (const y of this.nbs[x]) if (this.island[y] >= 0 && !ids.includes(this.island[y])) ids.push(this.island[y]);
    return ids;
  }
  canWhite(x: number, allowNew: boolean, cap = this.maxIsland): boolean {
    if (!this.sea[x]) return false;
    const ids = this.owners(x);
    if (ids.length > 1) return false;
    if (ids.length === 1 && this.sizes[ids[0]] >= cap) return false;
    if (ids.length === 0 && !allowNew) return false;
    return this.seaOkWithout(x);
  }
  makeWhite(x: number): number {
    let id = this.owners(x)[0];
    if (id === undefined) { id = this.sizes.length; this.sizes.push(0); }
    this.island[x] = id;
    this.sizes[id]++;
    this.sea[x] = 0;
    this.seaCount--;
    return id;
  }
  poolsAt(x: number): number {
    const { w, h } = this;
    const r = Math.floor(x / w), c = x % w;
    let cnt = 0;
    for (const [dr, dc] of [[0, 0], [0, -1], [-1, 0], [-1, -1]]) {
      const r0 = r + dr, c0 = c + dc;
      if (r0 < 0 || c0 < 0 || r0 >= h - 1 || c0 >= w - 1) continue;
      const i = r0 * w + c0;
      if (this.sea[i] && this.sea[i + 1] && this.sea[i + w] && this.sea[i + w + 1]) cnt++;
    }
    return cnt;
  }
  /**
   * 섬 칸 x 를 바다로 바꾼다 (2×2 바다가 생기지 않고 바다와 이어질 때만).
   * 섬이 둘 이상으로 갈라지면 숫자가 없는 조각은 새 섬 번호를 받는다. 새로 생긴 섬 번호 목록을 돌려준다(실패 시 null).
   */
  splitAt(x: number, keep: number): number[] | null {
    const id = this.island[x];
    if (id < 0 || this.sizes[id] < 2 || x === keep) return null;
    if (!this.nbs[x].some((y) => this.sea[y])) return null;
    this.sea[x] = 1;
    if (this.poolsAt(x) > 0) { this.sea[x] = 0; return null; }
    this.island[x] = -1;
    this.seaCount++;
    const rest: number[] = [];
    for (let i = 0; i < this.n; i++) if (this.island[i] === id) rest.push(i);
    const seen = new Set<number>();
    const parts: number[][] = [];
    for (const s of [keep, ...rest]) {
      if (seen.has(s)) continue;
      const part = [s];
      seen.add(s);
      for (let qi = 0; qi < part.length; qi++) for (const y of this.nbs[part[qi]]) if (this.island[y] === id && !seen.has(y)) { seen.add(y); part.push(y); }
      parts.push(part);
    }
    this.sizes[id] = parts[0].length;
    const fresh: number[] = [];
    for (const part of parts.slice(1)) {
      const nid = this.sizes.length;
      this.sizes.push(part.length);
      for (const c of part) this.island[c] = nid;
      fresh.push(nid);
    }
    return fresh;
  }
  hasPool(): boolean {
    for (let i = 0; i < this.n; i++) if (this.sea[i] && this.poolsAt(i)) return true;
    return false;
  }
}

export function makeLayout(w: number, h: number, rng: Rng, maxIsland: number, whiteFrac: number): Layout | null {
  const L = new Layout(w, h, maxIsland);
  const target = Math.round(L.n * whiteFrac);
  let white = 0;
  const scored = (filter: (x: number) => boolean, poolWeight: number) => {
    const cands: [number, number][] = [];
    for (let x = 0; x < L.n; x++) if (L.sea[x] && filter(x)) cands.push([x, L.poolsAt(x) * poolWeight + rng.next()]);
    return cands.sort((a, b) => b[1] - a[1]).map(([x]) => x);
  };
  // 1) 섬을 하나씩 목표 크기까지 키운다 (크기는 2 ~ maxIsland, 큰 쪽도 골고루)
  for (let guard = 0; white < target && guard < L.n; guard++) {
    const seed = scored((x) => L.owners(x).length === 0, 0.5).find((x) => L.canWhite(x, true));
    if (seed === undefined) break;
    const id = L.makeWhite(seed);
    white++;
    const size = 3 + rng.int(maxIsland - 2);
    while (L.sizes[id] < size && white < target) {
      const fr = scored((x) => L.owners(x).length === 1 && L.owners(x)[0] === id, 0.8);
      const x = fr.find((y) => L.canWhite(y, false));
      if (x === undefined) break;
      L.makeWhite(x);
      white++;
    }
  }
  // 2) 남은 2×2 바다: 옆 섬을 키우는 쪽을 먼저, 안 되면 1짜리 섬
  for (let guard = 0; guard < L.n; guard++) {
    if (!L.hasPool()) return L;
    const pc = scored((x) => L.poolsAt(x) > 0, 1);
    let x = pc.find((y) => L.owners(y).length === 1 && L.canWhite(y, false, maxIsland + 1));
    if (x === undefined) x = pc.find((y) => L.canWhite(y, true, maxIsland + 2));
    if (x === undefined) return null;
    L.makeWhite(x);
  }
  return null;
}

function groupsOf(L: Layout): Map<number, number[]> {
  const g = new Map<number, number[]>();
  for (let i = 0; i < L.n; i++) if (L.island[i] >= 0) {
    const a = g.get(L.island[i]) ?? [];
    a.push(i);
    g.set(L.island[i], a);
  }
  return g;
}

const unknownCount = (k: Known) => k.reduce((s, v) => s + (v === -1 ? 1 : 0), 0);

export function makePuzzle(round: Round, rng: Rng): { puzzle: NuriPuzzle; solution: number[] } | null {
  const spec = SPEC[round];
  const w = spec.size, h = spec.size;
  const frac = spec.white[0] + rng.next() * (spec.white[1] - spec.white[0]);
  const L = makeLayout(w, h, rng, spec.maxIsland, frac);
  if (!L) return null;
  const n = w * h;
  // 섬 번호 → 숫자 칸
  const clueAt = new Map<number, number>();
  for (const [id, cells] of groupsOf(L)) clueAt.set(id, rng.pick(cells));
  const lv = Math.min(round, 3);
  const cap = spec.maxIsland + 2;
  /** 한 번 바꾼 칸은 다시 바꾸지 않는다 (되돌리기 반복 방지) */
  const touched = new Set<number>();
  for (let rep = 0; rep < n / 2; rep++) {
    const clues = new Array(n).fill(0);
    for (const [id, cell] of clueAt) clues[cell] = L.sizes[id];
    const puzzle: NuriPuzzle = { w, h, clues };
    // 사람 기법으로 끝까지 풀리면 해가 하나뿐이다 (모든 추론이 건전하므로)
    const res = logicSolve(puzzle, undefined, lv);
    if (res.solved) return { puzzle, solution: L.sea.slice() };
    const unk = unknownCount(res.k);
    if (round === 4 && unk <= n * 0.25) {
      const r4 = logicSolve(puzzle, res.k, 4);
      if (r4.solved) return { puzzle, solution: L.sea.slice() };
    }
    // 막힌 곳 가장자리(이미 정해진 칸 옆) 한 칸에 실마리를 더한다
    const frontier: number[] = [];
    for (let i = 0; i < n; i++) {
      if (res.k[i] !== -1) continue;
      const r = Math.floor(i / w), c = i % w;
      const nbs = [r > 0 ? i - w : -1, r < h - 1 ? i + w : -1, c > 0 ? i - 1 : -1, c < w - 1 ? i + 1 : -1];
      if (nbs.some((y) => y >= 0 && res.k[y] !== -1)) frontier.push(i);
    }
    const inner = Array.from({ length: n }, (_, i) => i).filter((i) => res.k[i] === -1 && !frontier.includes(i));
    const pool = rng.shuffle(frontier).concat(rng.shuffle(inner));
    const seaCells = pool.filter((i) => L.sea[i] === 1);
    const whiteCells = pool.filter((i) => L.sea[i] === 0);
    const trySplit = (minPiece: number, needNew: boolean) => {
      for (const y of whiteCells) {
        const id = L.island[y];
        if (y === clueAt.get(id) || touched.has(y)) continue;
        const snap = { sea: L.sea.slice(), island: L.island.slice(), sizes: L.sizes.slice(), seaCount: L.seaCount };
        const fresh = L.splitAt(y, clueAt.get(id)!);
        if (!fresh) continue;
        if ((needNew && !fresh.length) || L.sizes[id] < minPiece || fresh.some((nid) => L.sizes[nid] < minPiece)) {
          Object.assign(L, snap);
          continue;
        }
        for (const nid of fresh) {
          const cells: number[] = [];
          for (let i = 0; i < n; i++) if (L.island[i] === nid) cells.push(i);
          clueAt.set(nid, rng.pick(cells));
        }
        touched.add(y);
        return true;
      }
      return false;
    };
    // 1) 섬을 갈라 새 숫자(조각이 2칸 이상), 2) 옆 섬 키우기, 3) 아무렇게나 가르기·줄이기, 4) 1짜리 섬
    if (trySplit(2, true)) continue;
    let x = seaCells.find((i) => !touched.has(i) && L.owners(i).length === 1 && L.canWhite(i, false, cap));
    if (x !== undefined) { L.makeWhite(x); touched.add(x); continue; }
    if (trySplit(1, false)) continue;
    x = seaCells.find((i) => L.owners(i).length === 0 && L.canWhite(i, true));
    if (x !== undefined) { clueAt.set(L.makeWhite(x), x); continue; }
    if (!whiteCells.length) return null;
    clueAt.set(L.island[whiteCells[0]], whiteCells[0]);
  }
  return null;
}

/** 1짜리 섬이 너무 많거나 섬이 다 작으면 밋밋하다 */
const MIN_MAX_CLUE: Record<Round, number> = { 1: 3, 2: 4, 3: 5, 4: 6 };
export function interesting(p: NuriPuzzle, round: Round): boolean {
  const clues = p.clues.filter((v) => v > 0);
  const ones = clues.filter((v) => v === 1).length;
  return ones <= clues.length * 0.4 && Math.max(...clues) >= MIN_MAX_CLUE[round];
}

export const make: Maker = (round, rng) => {
  const m = makePuzzle(round, rng);
  if (!m || !interesting(m.puzzle, round)) return null;
  const grade = gradeNuri(m.puzzle);
  if (!grade || grade.tier !== round) return null;
  return { puzzle: m.puzzle, solution: m.solution, grade, meta: { source: 'generated' }, explanation: explain(m.puzzle, grade) };
};
