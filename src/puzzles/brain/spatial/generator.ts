/**
 * 공간 지각 문제 생성 (Node 스크립트 전용, rng 로만 결정).
 * 모든 보기는 접기·회전 시뮬레이션으로 맞는지/틀린지 확인한 뒤 넣고, 마지막에 kind 의 검증으로 한 번 더 확인한다.
 */
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import {
  DIRS, ROTATIONS, canonKey, cellsKey, connected, fold, mirrorCells, normalize, oppositeOf, rotateCells,
  validViewKeys, viewKey, viewOf, viewsOf,
} from './cube';
import { MIRROR, ORIENTED, SHAPES, mul2, rotPow } from './glyphs';
import { correctOptions, gradeSpatial, polyVisible, stackVisible } from './kind';
import { explanationOf, straightOpposite } from './texts';
import type { Cell3, CubeView, NetFace, SpatialPuzzle } from './types';

// ── 전개도 ───────────────────────────────────────
function randomNet(rng: Rng): { x: number; y: number }[] {
  for (;;) {
    const cells = [{ x: 0, y: 0 }];
    const has = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
    while (cells.length < 6) {
      const c = rng.pick(cells);
      const [dx, dy] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      if (!has(c.x + dx, c.y + dy)) cells.push({ x: c.x + dx, y: c.y + dy });
    }
    if (!fold(cells)) continue;
    const mx = Math.min(...cells.map((c) => c.x)), my = Math.min(...cells.map((c) => c.y));
    const out = cells.map((c) => ({ x: c.x - mx, y: c.y - my }));
    // 화면에 맞게 가로로 긴 쪽이 되도록 (세로 4칸 이상이면 눕힌다)
    const H = Math.max(...out.map((c) => c.y)) + 1;
    const W = Math.max(...out.map((c) => c.x)) + 1;
    const placed = H > W ? out.map((c) => ({ x: c.y, y: W - 1 - c.x })) : out;
    return placed.sort((a, b) => a.y - b.y || a.x - b.x);
  }
}

function makeOpposite(rng: Rng): SpatialPuzzle | null {
  const cells = randomNet(rng);
  const glyphs = rng.shuffle(Object.keys(SHAPES)).slice(0, 6);
  const net: NetFace[] = cells.map((c, i) => ({ ...c, glyph: glyphs[i], rot: 0 }));
  const target = rng.int(6);
  const options = rng.shuffle([0, 1, 2, 3, 4, 5].filter((i) => i !== target));
  const p: SpatialPuzzle = { mode: 'opposite', net, target, options };
  // 일직선 한 칸 건너(쉬운 경우)만 몰리지 않게 절반 이상은 꺾인 위치로
  if (straightOpposite(p) && rng.next() < 0.6) return null;
  return p;
}

function makeFold(rng: Rng): SpatialPuzzle | null {
  const cells = randomNet(rng);
  const glyphs = rng.shuffle(Object.keys(ORIENTED));
  const net: NetFace[] = cells.map((c, i) => ({ ...c, glyph: glyphs[i], rot: rng.int(4) }));
  const frames = fold(net)!;
  const valid = validViewKeys(net);
  const correct = viewOf(frames, rng.pick(ROTATIONS));
  const options: CubeView[] = [correct];
  const why: string[] = ['ok'];
  const keys = new Set([viewKey(net, correct)]);
  const types = rng.shuffle(['rot', 'rot', 'mirror', 'swap', 'opp']);
  const chiral = (f: number) => ['F', 'L', 'Z'].includes(net[f].glyph);
  for (let tries = 0; options.length < 4 && tries < 60; tries++) {
    const type = types[tries % types.length];
    const base = viewOf(frames, rng.pick(ROTATIONS)).map((f) => ({ face: f.face, m: [...f.m] })) as CubeView;
    const d = rng.int(3);
    let w = type;
    if (type === 'rot') {
      base[d].m = mul2(base[d].m, rotPow(1 + rng.int(3)));
      w = `rot:${base[d].face}`;
    } else if (type === 'mirror') {
      if (!chiral(base[d].face)) continue;
      base[d].m = mul2(base[d].m, MIRROR);
      w = `mirror:${base[d].face}`;
    } else if (type === 'swap') {
      const e = (d + 1 + rng.int(2)) % 3;
      const t = base[d].face;
      base[d].face = base[e].face;
      base[e].face = t;
      w = `swap:${base[d].face},${base[e].face}`;
    } else {
      base[d].face = oppositeOf(frames, base[d].face);
      base[d].m = rotPow(rng.int(4));
      w = 'opp';
    }
    const k = viewKey(net, base);
    if (valid.has(k) || keys.has(k)) continue;
    keys.add(k);
    options.push(base);
    why.push(w);
  }
  if (options.length < 4) return null;
  const order = rng.shuffle([0, 1, 2, 3]);
  return { mode: 'fold', net, options: order.map((i) => options[i]), why: order.map((i) => why[i]) };
}

// ── 쌓기나무 ─────────────────────────────────────
function randomPoly(n: number, rng: Rng): Cell3[] {
  const cells: Cell3[] = [[0, 0, 0]];
  const has = (c: Cell3) => cells.some((d) => d[0] === c[0] && d[1] === c[1] && d[2] === c[2]);
  while (cells.length < n) {
    const c = rng.pick(cells);
    const d = rng.pick(DIRS);
    const nc: Cell3 = [c[0] + d[0], c[1] + d[1], c[2] + d[2]];
    if (!has(nc)) cells.push(nc);
  }
  return normalize(cells);
}

const spans3D = (cells: Cell3[]) => [0, 1, 2].every((i) => new Set(cells.map((c) => c[i])).size >= 2);

/** 보이게 놓인 회전 (그림이 다른 것들과 겹치지 않게) */
function placeVisible(cells: Cell3[], rng: Rng, avoid: Set<string>): Cell3[] | null {
  for (const R of rng.shuffle(ROTATIONS.slice())) {
    const c = normalize(rotateCells(cells, R));
    if (avoid.has(cellsKey(c)) || !polyVisible(c)) continue;
    return c;
  }
  return null;
}

/** 블록 하나를 다른 자리로 옮긴 모양 */
function changeOne(cells: Cell3[], rng: Rng, banned: Set<string>): Cell3[] | null {
  for (let t = 0; t < 40; t++) {
    const i = rng.int(cells.length);
    const rest = cells.filter((_, j) => j !== i);
    if (!connected(rest)) continue;
    const base = rng.pick(rest);
    const d = rng.pick(DIRS);
    const nc: Cell3 = [base[0] + d[0], base[1] + d[1], base[2] + d[2]];
    if (cells.some((c) => c[0] === nc[0] && c[1] === nc[1] && c[2] === nc[2])) continue;
    const next = [...rest, nc];
    const k = canonKey(next);
    if (banned.has(k)) continue;
    return normalize(next);
  }
  return null;
}

function makePoly(rng: Rng): SpatialPuzzle | null {
  const n = 5 + rng.int(3);
  const shape = randomPoly(n, rng);
  if (!spans3D(shape)) return null;
  const key = canonKey(shape);
  const mirror = mirrorCells(shape);
  const mkey = canonKey(mirror);
  if (key === mkey) return null; // 거울상이 같으면 거울 오답을 만들 수 없다
  const pics = new Set<string>();
  const use = (c: Cell3[] | null) => {
    if (c) pics.add(cellsKey(c));
    return c;
  };
  const banned = new Set([key, mkey]);
  const odd = rng.next() < 0.4;
  if (!odd) {
    const ref = use(placeVisible(shape, rng, pics));
    const correct = use(placeVisible(shape, rng, pics));
    const mir = use(placeVisible(mirror, rng, pics));
    if (!ref || !correct || !mir) return null;
    const opts: Cell3[][] = [correct, mir];
    const why = ['ok', 'mirror'];
    for (let t = 0; t < 2; t++) {
      const ch = changeOne(shape, rng, banned);
      if (!ch) return null;
      banned.add(canonKey(ch));
      const placed = use(placeVisible(ch, rng, pics));
      if (!placed) return null;
      opts.push(placed);
      why.push('changed');
    }
    const order = rng.shuffle([0, 1, 2, 3]);
    return { mode: 'rotate', ref, options: order.map((i) => opts[i]), why: order.map((i) => why[i]) };
  }
  const opts: Cell3[][] = [];
  for (let t = 0; t < 3; t++) {
    const c = use(placeVisible(shape, rng, pics));
    if (!c) return null;
    opts.push(c);
  }
  let w = 'mirror';
  let other: Cell3[] | null = mirror;
  if (rng.next() < 0.4) {
    other = changeOne(shape, rng, banned);
    w = 'changed';
  }
  const placed = other && use(placeVisible(other, rng, pics));
  if (!placed) return null;
  opts.push(placed);
  const why = ['ok', 'ok', 'ok', w];
  const order = rng.shuffle([0, 1, 2, 3]);
  return { mode: 'odd', options: order.map((i) => opts[i]), why: order.map((i) => (why[i] === 'ok' ? 'same' : why[i])) };
}

// ── 3면도 ───────────────────────────────────────
function randomStack(nx: number, ny: number, rng: Rng): number[] | null {
  for (let t = 0; t < 200; t++) {
    const h = Array.from({ length: nx * ny }, () => (rng.next() < 0.25 ? 0 : 1 + rng.int(3)));
    const cubes = h.reduce((a, b) => a + b, 0);
    const cellsOn = h.filter((v) => v > 0).length;
    if (cubes < 7 || cubes > 14 || cellsOn < 5) continue;
    if (!stackVisible(h, ny)) continue;
    return h;
  }
  return null;
}

function mutateStack(h: number[], rng: Rng): number[] {
  const g = h.slice();
  const kind = rng.int(3);
  const i = rng.int(g.length);
  if (kind === 0) g[i] = Math.max(0, Math.min(3, g[i] + (rng.next() < 0.5 ? 1 : -1)));
  else if (kind === 1) {
    const j = rng.int(g.length);
    [g[i], g[j]] = [g[j], g[i]];
  } else {
    const j = rng.int(g.length);
    if (g[i] > 0 && g[j] < 3) {
      g[i]--;
      g[j]++;
    }
  }
  return g;
}

function makeViews(rng: Rng): SpatialPuzzle | null {
  const nx = 3, ny = 3;
  const h = randomStack(nx, ny, rng);
  if (!h) return null;
  const v = viewsOf(h, nx, ny);
  const want = [v.front, v.side, v.top].map((a) => a.join());
  const seen = new Set([h.join()]);
  const near: number[][] = [];
  const far: number[][] = [];
  for (let t = 0; t < 300 && near.length < 3; t++) {
    let g = mutateStack(h, rng);
    if (rng.next() < 0.3) g = mutateStack(g, rng);
    const k = g.join();
    if (seen.has(k) || g.every((x) => x === 0) || !stackVisible(g, ny)) continue;
    const gv = viewsOf(g, nx, ny);
    const same = [gv.front, gv.side, gv.top].map((a, i) => a.join() === want[i]).filter(Boolean).length;
    if (same === 3) continue;
    seen.add(k);
    (same === 2 ? near : far).push(g);
  }
  const wrong = [...near, ...far].slice(0, 3);
  if (wrong.length < 3) return null;
  const opts = [h, ...wrong];
  const order = rng.shuffle([0, 1, 2, 3]);
  return {
    mode: 'views', nx, ny, front: v.front, side: v.side, top: v.top,
    options: order.map((i) => opts[i]), why: order.map((i) => (i === 0 ? 'ok' : 'views')),
  };
}

const MAKERS: Record<Round, (rng: Rng) => SpatialPuzzle | null> = {
  1: makeOpposite,
  2: makeFold,
  3: makePoly,
  4: makeViews,
};

export const make: Maker = (round, rng) => {
  const p = MAKERS[round](rng);
  if (!p) return null;
  const c = correctOptions(p);
  if (!c || c.length !== 1) return null;
  const grade = gradeSpatial(p);
  if (!grade || grade.tier !== round) return null;
  return { puzzle: p, solution: c[0], grade, explanation: explanationOf(p, c[0]), meta: { source: 'generated', note: p.mode } };
};
