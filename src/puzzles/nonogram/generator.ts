/** Node 전용: 노노그램 생성기. 직접 그린 그림 → 단서 → 유일해·등급 확인 (필요하면 몇 칸 보정) */
import type { Rng } from '../../core/rng';
import type { GradeResult, Round } from '../../core/types';
import { applyTexture, rasterize, type Texture } from './art/raster';
import { MOTIFS } from './art/motifs';
import {
  countNonogram, fullMask, gradeNonogram, isSingle, logicSolveNonogram, NONO_RULES, type NonoTrace, propagate,
} from './logic';
import { cluesFromImage, type NonogramPuzzle } from './types';

export interface NonoCandidate {
  puzzle: NonogramPuzzle;
  solution: string;
  grade: GradeResult;
  meta: { source: 'generated'; title: string; note: string };
}

interface Plan {
  sizes: number[];
  textures: Texture[];
  color: boolean;
  repair: boolean;
}

function planFor(round: Round, rng: Rng): Plan {
  switch (round) {
    case 1:
      return { sizes: [15], textures: ['solid', 'solid', 'dots'], color: false, repair: true };
    case 2:
      return { sizes: [20], textures: ['solid', 'dots', 'stripes'], color: false, repair: true };
    case 3:
      return { sizes: [20, 25], textures: ['noise', 'checker', 'diag', 'noise'], color: false, repair: false };
    case 4:
      return { sizes: [25, 30], textures: ['noise', 'noise', 'checker'], color: rng.next() < 0.4, repair: false };
  }
}

export function buildPuzzle(img: number[], n: number, palette: string[], title: string): NonogramPuzzle {
  const { rows, cols } = cluesFromImage(img, n, n);
  return { width: n, height: n, rows, cols, palette, title };
}

/** 줄 추론만으로 풀리도록 그림을 최소한으로 보정 (라운드 1·2) */
function repairForLine(img: number[], n: number, palette: string[], title: string, rng: Rng, maxEdits = 4) {
  let cur = img.slice();
  for (let e = 0; e <= maxEdits; e++) {
    const p = buildPuzzle(cur, n, palette, title);
    const st = new Uint8Array(n * n).fill(fullMask(p));
    if (!propagate(p, st).ok) return null;
    const unknown: number[] = [];
    st.forEach((m, i) => !isSingle(m) && unknown.push(i));
    if (unknown.length === 0) return { img: cur, edits: e };
    if (e === maxEdits) return null;
    // 미정 칸 몇 개를 뒤집어 보고 가장 많이 풀리는 것 선택
    let best: number[] | null = null;
    let bestLeft = Infinity;
    for (const i of rng.shuffle(unknown.slice()).slice(0, 10)) {
      const t = cur.slice();
      t[i] = t[i] ? 0 : 1;
      const tp = buildPuzzle(t, n, palette, title);
      const ts = new Uint8Array(n * n).fill(fullMask(tp));
      if (!propagate(tp, ts).ok) continue;
      const left = ts.reduce((k, m) => k + (isSingle(m) ? 0 : 1), 0);
      if (left < bestLeft) {
        bestLeft = left;
        best = t;
      }
    }
    if (!best) return null;
    cur = best;
  }
  return null;
}

/**
 * 라운드 3·4: 그림을 유지한 채 칸 몇 개를 바꿔 가며(언덕 오르기) 목표 난이도까지 끌어올린다.
 * 바꾸는 칸 수는 전체의 maxFrac 이하로 제한해 그림이 알아볼 수 있게 남도록 한다.
 */
function harden(
  start: number[], n: number, palette: string[], title: string, round: Round, rng: Rng, maxIter = 500, maxFrac = 0.1,
): { img: number[]; edits: number } | null {
  const R = NONO_RULES;
  const color = palette.length > 1;
  const evalImg = (img: number[]) => logicSolveNonogram(buildPuzzle(img, n, palette, title));
  const target = (t: NonoTrace) =>
    round === 3
      ? t.unknownAfterLine >= R.r3MinUnknown && t.contradictions >= 1 && t.contradictions <= R.r3MaxContradictions
      : t.contradictions >= (color ? R.r4MinContradictionsColor : R.r4MinContradictionsMono);
  const score = (t: NonoTrace) =>
    round === 3
      ? Math.min(t.unknownAfterLine, 0.45) * 100 - Math.max(0, t.contradictions - R.r3MaxContradictions) * 4
      : t.contradictions + t.unknownAfterLine * 20;

  let cur = start.slice();
  let curT = evalImg(cur);
  if (!curT.solved) return null;
  let curS = score(curT);
  // 그림 영역(채워진 칸의 외곽 상자) 안에서만 바꾼다
  let r0 = n, r1 = 0, c0 = n, c1 = 0;
  start.forEach((v, i) => {
    if (!v) return;
    const r = Math.floor(i / n), c = i % n;
    r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
  });
  const maxEdits = Math.floor(n * n * maxFrac);
  for (let it = 0; it < maxIter; it++) {
    if (target(curT)) {
      const edits = cur.reduce((k, v, i) => k + (v !== start[i] ? 1 : 0), 0);
      return { img: cur, edits };
    }
    const r = r0 + rng.int(r1 - r0 + 1), c = c0 + rng.int(c1 - c0 + 1);
    const i = r * n + c;
    const t = cur.slice();
    if (t[i]) t[i] = 0;
    else t[i] = color ? (start[i] || 1 + rng.int(palette.length)) : 1;
    const edits = t.reduce((k, v, j) => k + (v !== start[j] ? 1 : 0), 0);
    if (edits > maxEdits) continue;
    const tt = evalImg(t);
    if (!tt.solved) continue;
    const s = score(tt);
    if (s >= curS) {
      cur = t;
      curT = tt;
      curS = s;
    }
  }
  return null;
}

export function makeNonogram(
  round: Round, rng: Rng, avoid: Set<string> = new Set(), forceColor = false,
): NonoCandidate | null {
  const plan = planFor(round, rng);
  if (forceColor && round === 4) plan.color = true;
  const pool = MOTIFS.filter((m) => !avoid.has(m.id));
  const motif = rng.pick(pool.length ? pool : MOTIFS);
  const n = rng.pick(plan.sizes);
  const texture = rng.pick(plan.textures);
  const color = plan.color && motif.palette.length > 1;
  const scale = 0.86 + rng.next() * 0.14;
  const raw = rasterize(motif, {
    size: n, scale, mirror: rng.next() < 0.5,
    dx: (rng.next() - 0.5) * (1 - scale) * 0.8, dy: (rng.next() - 0.5) * (1 - scale) * 0.8,
    mono: !color,
  });
  const noiseP = round === 3 ? 0.12 + rng.next() * 0.18 : 0.2 + rng.next() * 0.15;
  let img = applyTexture(raw, n, texture, () => rng.next(), noiseP);
  const palette = color ? motif.palette : ['ink'];
  let edits = 0;
  if (plan.repair) {
    const r = repairForLine(img, n, palette, motif.title, rng);
    if (!r) return null;
    img = r.img;
    edits = r.edits;
  } else {
    let r = harden(img, n, palette, motif.title, round, rng);
    if (!r && img.some((v, i) => v !== raw[i])) r = harden(raw, n, palette, motif.title, round, rng);
    if (!r) return null;
    img = r.img;
    edits = r.edits;
  }
  if (img.filter((v) => v).length < n * n * 0.2) return null; // 너무 빈 그림
  const puzzle = buildPuzzle(img, n, palette, motif.title);
  const grade = gradeNonogram(puzzle);
  if (!grade || grade.tier !== round) return null;
  if (countNonogram(puzzle, 2) !== 1) return null;
  return {
    puzzle,
    solution: img.join(''),
    grade,
    meta: { source: 'generated', title: motif.title, note: `${motif.id}/${n}/${texture}${color ? '/color' : ''}${edits ? `/보정${edits}칸` : ''}` },
  };
}
