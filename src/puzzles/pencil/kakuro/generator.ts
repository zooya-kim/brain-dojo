/**
 * 카쿠로 생성:
 *   1) 180° 대칭 무작위 판 모양 (모든 줄 2칸 이상, 라운드별 최대 길이, 흰칸 연결)
 *   2) 줄 안 중복 없이 무작위로 숫자 채우기
 *   3) 해가 둘 이상이면 두 해가 다른 칸 하나의 숫자를 바꿔 합을 다시 계산 (조합이 적은 합 쪽으로 기울임) → 유일해가 될 때까지 반복
 *   4) 사람 기법 등급이 라운드와 맞으면 채택
 */
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { def, SIZE } from './kind';
import { bit, COMBOS, digitsOf, makeCtx, searchSolutions, TECH_BY_ID } from './logic';
import type { KakuroCell, KakuroPuzzle } from './types';

interface Params { density: number; maxRun: number; bias: number; iters: number }
const PARAMS: Record<Round, Params> = {
  1: { density: 0.24, maxRun: 4, bias: 0.95, iters: 40 },
  2: { density: 0.24, maxRun: 5, bias: 0.7, iters: 80 },
  3: { density: 0.26, maxRun: 6, bias: 0.6, iters: 140 },
  4: { density: 0.27, maxRun: 6, bias: 0.55, iters: 180 },
};

export function layout(W: number, H: number, rng: Rng, pr: Params): boolean[] | null {
  const white = new Array(W * H).fill(false);
  const interior: number[] = [];
  for (let r = 1; r < H; r++) for (let c = 1; c < W; c++) { white[r * W + c] = true; interior.push(r * W + c); }
  const sym = (i: number) => (H - Math.floor(i / W)) * W + (W - (i % W));
  const runLen = (i: number, dr: number, dc: number) => {
    let len = 1;
    for (const s of [1, -1]) {
      let r = Math.floor(i / W) + dr * s, c = (i % W) + dc * s;
      while (r >= 0 && c >= 0 && r < H && c < W && white[r * W + c]) { len++; r += dr * s; c += dc * s; }
    }
    return len;
  };
  const connected = () => {
    const whites = interior.filter((i) => white[i]);
    if (!whites.length) return false;
    const seen = new Set([whites[0]]);
    const stack = [whites[0]];
    while (stack.length) {
      const i = stack.pop()!;
      const r = Math.floor(i / W), c = i % W;
      for (const [rr, cc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
        const j = rr * W + cc;
        if (rr >= 0 && cc >= 0 && rr < H && cc < W && white[j] && !seen.has(j)) { seen.add(j); stack.push(j); }
      }
    }
    return seen.size === whites.length;
  };
  // 검은 칸 한 쌍을 놓아도 모든 줄이 2칸 이상이고 흰칸이 이어져 있을 때만 놓는다
  const valid = () => interior.every((i) => !white[i] || (runLen(i, 0, 1) >= 2 && runLen(i, 1, 0) >= 2)) && connected();
  const tooLong = () => interior.filter((i) => white[i] && (runLen(i, 0, 1) > pr.maxRun || runLen(i, 1, 0) > pr.maxRun));
  const target = Math.round(interior.length * pr.density);
  let blacks = 0;
  for (let tries = 0; tries < 400; tries++) {
    const long = tooLong();
    if (blacks >= target && !long.length) break;
    const i = rng.pick(long.length && rng.next() < 0.8 ? long : interior);
    if (!white[i]) continue;
    const j = sym(i);
    white[i] = false; white[j] = false;
    if (valid()) blacks += i === j ? 1 : 2;
    else { white[i] = true; white[j] = true; }
  }
  if (blacks < target || tooLong().length) return null;
  return white;
}

/** 판 모양 + 숫자 → 문제 (합은 숫자에서 계산) */
function toPuzzle(W: number, H: number, white: boolean[], vals: number[] | null): KakuroPuzzle {
  const cells: KakuroCell[] = white.map((x) => (x ? 0 : [0, 0]));
  for (let i = 0; i < W * H; i++) {
    if (white[i]) continue;
    const r = Math.floor(i / W), c = i % W;
    let across = 0, down = 0;
    if (c + 1 < W && white[i + 1]) for (let k = c + 1; k < W && white[r * W + k]; k++) across += vals ? vals[r * W + k] : 1;
    if (r + 1 < H && white[i + W]) for (let k = r + 1; k < H && white[k * W + c]; k++) down += vals ? vals[k * W + c] : 1;
    cells[i] = [down, across];
  }
  return { w: W, h: H, cells };
}

function fill(W: number, H: number, white: boolean[], rng: Rng): number[] | null {
  const shape = makeCtx(toPuzzle(W, H, white, null));
  const vals = new Array(W * H).fill(0);
  let nodes = 0;
  const rec = (k: number): boolean => {
    if (k === shape.whites.length) return true;
    if (++nodes > 20000) return false;
    const c = shape.whites[k];
    let used = 0;
    for (const q of shape.peers[c]) if (vals[q]) used |= bit(vals[q]);
    for (const d of rng.shuffle(digitsOf(0x3fe & ~used))) {
      vals[c] = d;
      if (rec(k + 1)) return true;
    }
    vals[c] = 0;
    return false;
  };
  return rec(0) ? vals : null;
}

/** 무작위 판에서 유일해 문제 하나 (등급 확인 전) */
export function build(round: Round, rng: Rng): { puzzle: KakuroPuzzle; vals: number[] } | null {
  const [W, H] = SIZE[round];
  const pr = PARAMS[round];
  const white = layout(W, H, rng, pr);
  if (!white) return null;
  const vals = fill(W, H, white, rng);
  if (!vals) return null;
  const shape = makeCtx(toPuzzle(W, H, white, null));
  const nComb = (len: number, s: number) => (s >= 1 && s <= 45 ? COMBOS[len][s].length : 99);
  for (let it = 0; it < pr.iters; it++) {
    const puzzle = toPuzzle(W, H, white, vals);
    const res = searchSolutions(makeCtx(puzzle), 2, 60000);
    if (res.aborted) return null;
    const mine = vals.join('');
    if (res.sols.length === 1) return { puzzle, vals };
    const alt = res.sols.find((s) => s !== mine);
    if (!alt) return null;
    const diff = shape.whites.filter((c) => Number(alt[c]) !== vals[c]);
    const c = rng.pick(diff);
    let used = 0;
    for (const q of shape.peers[c]) used |= bit(vals[q]);
    const opts = digitsOf(0x3fe & ~used & ~bit(vals[c]));
    if (!opts.length) continue;
    let d = rng.pick(opts);
    if (rng.next() < pr.bias) {
      // 바꾼 뒤 가로·세로 줄의 조합 수가 가장 적은 숫자
      const [ra, rd] = shape.runOf[c].map((id) => shape.runs[id]);
      const sumOf = (cells: number[]) => cells.reduce((a, q) => a + vals[q], 0);
      const sa = sumOf(ra.cells) - vals[c], sd = sumOf(rd.cells) - vals[c];
      let bestScore = 1e9;
      for (const x of rng.shuffle(opts.slice())) {
        const sc = nComb(ra.cells.length, sa + x) + nComb(rd.cells.length, sd + x);
        if (sc < bestScore) { bestScore = sc; d = x; }
      }
    }
    vals[c] = d;
  }
  return null;
}

export const make: Maker = (round, rng) => {
  const b = build(round, rng);
  if (!b) return null;
  const { puzzle, vals } = b;
  const grade = def.grader.grade(puzzle);
  if (!grade || grade.tier !== round) return null;
  const ctx = makeCtx(puzzle);
  const used = Object.entries(grade.techniqueCounts)
    .sort((a, b2) => TECH_BY_ID[b2[0] as keyof typeof TECH_BY_ID].level - TECH_BY_ID[a[0] as keyof typeof TECH_BY_ID].level)
    .map(([id, n]) => `${TECH_BY_ID[id as keyof typeof TECH_BY_ID].name} ${n}회`);
  const hardest = TECH_BY_ID[grade.hardest as keyof typeof TECH_BY_ID];
  const unique = ctx.runs.filter((r) => COMBOS[r.cells.length][r.sum].length === 1).length;
  const explanation =
    `가장 어려운 단계는 ‘${hardest.name}’(P${hardest.level})예요. 사용한 기법: ${used.join(', ')}.` +
    ` 조합이 하나뿐인 줄이 ${unique}개 있어요. 그런 줄부터 적어 두면 실마리가 잡혀요.`;
  return {
    puzzle,
    solution: vals.join(''),
    grade,
    explanation,
    meta: { source: 'generated', note: `${puzzle.w}x${puzzle.h} white=${ctx.whites.length} runs=${ctx.runs.length}` },
  };
};
