/**
 * 성냥개비 문제 생성 (Node 스크립트 전용, rng 로만 결정).
 * 등식: 참인 식 → k개를 옮겨 '모양은 맞지만 거짓인 식'을 만든 뒤, 거기서 1~k개 옮기기 전수 탐색으로 해가 하나인지 확인.
 * 도형: 격자 칸 몇 개의 테두리(폴리오미노)를 시작 그림으로 두고, 1~k개 옮기기 전수 탐색 결과에서
 *       '정사각형 T개(+조건)'를 만족하는 배치가 정확히 하나인 T 를 고른다.
 */
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { gradeMatch } from './kind';
import {
  DIGIT_MASK, OP_MASK, analyze, eqPositionCount, eqSlots, forEachMove, hEdge, readEq, readShape, shapePositionCount,
  slotOfPos, sortNum, toCfg, vEdge, type Found,
} from './logic';
import { eqChanges, eqExplanation, eqSolText, shapeExplanation } from './texts';
import type { EqPuzzle, ShapeCond, ShapePuzzle } from './types';

// ── 등식 ─────────────────────────────────────────
const LAYOUTS = [[1, 1, 1], [1, 1, 2], [2, 1, 1], [1, 1, 1]];

const eqCache = new Map<string, string[][]>();
/** 이 배치로 만들 수 있는 모든 참인 식 (칸별 기호) */
function trueEquations(layout: number[]): string[][] {
  const key = layout.join(',');
  const hit = eqCache.get(key);
  if (hit) return hit;
  const range = (len: number) => (len === 1 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : Array.from({ length: 90 }, (_, i) => i + 10));
  const [A, B, C] = layout.map(range);
  const out: string[][] = [];
  const opsList: [string, string][] = [['+', '='], ['-', '='], ['=', '+'], ['=', '-']];
  for (const a of A) for (const b of B) for (const c of C) {
    for (const [o1, o2] of opsList) {
      const ok = o2 === '='
        ? (o1 === '+' ? a + b : a - b) === c
        : a === (o2 === '+' ? b + c : b - c);
      if (ok) out.push([...String(a).split(''), o1, ...String(b).split(''), o2, ...String(c).split('')]);
    }
  }
  eqCache.set(key, out);
  return out;
}

function sticksOf(layout: number[], symbols: string[]): number[] {
  const out: number[] = [];
  eqSlots(layout).forEach((s, i) => {
    const m = s.type === 'd' ? DIGIT_MASK[Number(symbols[i])] : OP_MASK[symbols[i]];
    for (let b = 0; b < s.size; b++) if (m & (1 << b)) out.push(s.base + b);
  });
  return out;
}

function makeEq(round: Round, rng: Rng, usedNotes: Set<string>, usedSig: Map<string, number>) {
  const k = round === 1 ? 1 : 2;
  const layout = rng.pick(LAYOUTS);
  const goal = rng.pick(trueEquations(layout));
  const s0 = sticksOf(layout, goal);
  const total = eqPositionCount(layout);
  const slots = eqSlots(layout);
  // 정답에서 k개 옮겨 '모양은 맞지만 거짓인 식'이 되는 시작 배치 후보
  const starts: number[][] = [];
  forEachMove(s0, total, k, (cfg, removed, added) => {
    if (removed.length !== k) return;
    if (k === 1) {
      const a = slotOfPos(layout, removed[0]);
      const b = slotOfPos(layout, added[0]);
      if (a === b && slots[a].type === 'd') return; // 한 숫자 안 이동은 R1 기준에 맞지 않는다
    }
    const r = readEq(layout, cfg);
    if (!r.wellFormed || r.truth) return;
    const st: number[] = [];
    for (let i = 0; i < total; i++) if (cfg[i]) st.push(i);
    starts.push(st);
  });
  if (!starts.length) return null;
  rng.shuffle(starts);
  for (const sticks of starts.slice(0, 4)) {
    const p: EqPuzzle = { kind: 'eq', layout, sticks, k };
    const a = analyze(p, 2);
    if (a.startIsGoal || a.solutions.length !== 1) continue;
    const sol = a.solutions[0];
    const text = eqSolText(p, sol);
    // 같은 식, 같은 기호 바뀜이 풀에 너무 자주 나오지 않게
    if (usedNotes.has(text)) return null;
    const sig = eqChanges(p, sol).map((c) => `${c.before}>${c.after}`);
    if (sig.some((s) => (usedSig.get(s) ?? 0) >= 3)) return null;
    const note = `${text}|${sig.join(',')}`;
    const grade = gradeMatch(p);
    if (!grade || grade.tier !== round) continue;
    return { p, sol, grade, note, explanation: eqExplanation(p, sol) };
  }
  return null;
}

// ── 도형 ─────────────────────────────────────────
function polyomino(w: number, h: number, size: number, rng: Rng): number[] {
  const cells = new Set<number>([rng.int(w * h)]);
  let guard = 0;
  while (cells.size < size && guard++ < 200) {
    const list = [...cells];
    const c = rng.pick(list);
    const x = c % w, y = Math.floor(c / w);
    const nb: number[] = [];
    if (x > 0) nb.push(c - 1);
    if (x < w - 1) nb.push(c + 1);
    if (y > 0) nb.push(c - w);
    if (y < h - 1) nb.push(c + w);
    cells.add(rng.pick(nb));
  }
  return [...cells];
}

function outline(w: number, h: number, cells: number[]): number[] {
  const set = new Set<number>();
  for (const c of cells) {
    const x = c % w, y = Math.floor(c / w);
    set.add(hEdge(w, x, y));
    set.add(hEdge(w, x, y + 1));
    set.add(vEdge(w, h, x, y));
    set.add(vEdge(w, h, x + 1, y));
  }
  return sortNum([...set]);
}

interface Bucket {
  n: number;
  first: Found | null;
}
const bucket = (): Bucket => ({ n: 0, first: null });
const push = (b: Bucket, f: () => Found) => {
  b.n++;
  if (b.n === 1) b.first = f();
};

/** 그림 모양 키: 돌리기·뒤집기·평행 이동을 무시한 개비 집합 */
function figureKey(w: number, h: number, sticks: number[]): string {
  const hCount = (h + 1) * w;
  const segs = sticks.map((e) => {
    if (e < hCount) {
      const y = Math.floor(e / w), x = e % w;
      return [x, y, x + 1, y];
    }
    const i = e - hCount;
    const y = Math.floor(i / (w + 1)), x = i % (w + 1);
    return [x, y, x, y + 1];
  });
  const T: ((x: number, y: number) => [number, number])[] = [
    (x, y) => [x, y], (x, y) => [-x, y], (x, y) => [x, -y], (x, y) => [-x, -y],
    (x, y) => [y, x], (x, y) => [-y, x], (x, y) => [y, -x], (x, y) => [-y, -x],
  ];
  let best = '';
  for (const t of T) {
    const s = segs.map(([a, b, c, d]) => [...t(a, b), ...t(c, d)]);
    const mx = Math.min(...s.flatMap((q) => [q[0], q[2]]));
    const my = Math.min(...s.flatMap((q) => [q[1], q[3]]));
    const key = s
      .map(([a, b, c, d]) => {
        const p1 = `${a - mx},${b - my}`, p2 = `${c - mx},${d - my}`;
        return p1 < p2 ? `${p1}-${p2}` : `${p2}-${p1}`;
      })
      .sort()
      .join(' ');
    if (!best || key < best) best = key;
  }
  return best;
}

function makeShape(round: Round, rng: Rng, usedNotes: Set<string>) {
  const [w, h] = rng.pick([[3, 3], [4, 3], [3, 3]]);
  const k = round === 3 ? 2 : (w === 3 && rng.next() < 0.4 ? 3 : 2);
  const size = w * h === 9 ? 4 + rng.int(4) : 5 + rng.int(5);
  const sticks = outline(w, h, polyomino(w, h, size, rng));
  const fig = figureKey(w, h, sticks);
  if (usedNotes.has(fig)) return null;
  const total = shapePositionCount(w, h);
  const startR = readShape(w, h, toCfg(total, sticks));
  // 정사각형 수 T 별로: 남는 개비 없는 배치 / 같은 크기 / 공유 없음
  const all = new Map<number, Bucket>();
  const same = new Map<number, Bucket>();
  const share = new Map<number, Bucket>();
  const get = (m: Map<number, Bucket>, t: number) => {
    let b = m.get(t);
    if (!b) m.set(t, (b = bucket()));
    return b;
  };
  forEachMove(sticks, total, k, (cfg, removed, added) => {
    const r = readShape(w, h, cfg);
    if (r.loose > 0 || !r.squares.length) return;
    const t = r.squares.length;
    const f = () => {
      const s: number[] = [];
      for (let i = 0; i < total; i++) if (cfg[i]) s.push(i);
      return { removed: removed.slice(), added: added.slice(), sticks: s };
    };
    push(get(all, t), f);
    if (r.sameSize) push(get(same, t), f);
    if (r.noShare) push(get(share, t), f);
  });
  const cands: { target: number; cond?: ShapeCond; sol: Found }[] = [];
  const startT = startR.squares.length;
  if (round === 3) {
    for (const [t, b] of all) {
      if (b.n === 1 && t !== startT && b.first!.removed.length === k) cands.push({ target: t, sol: b.first! });
    }
  } else {
    const conds: [ShapeCond, Map<number, Bucket>, boolean][] = [
      ['same-size', same, startR.sameSize],
      ['no-share', share, startR.noShare],
    ];
    for (const [cond, m, startOk] of conds) {
      for (const [t, b] of m) {
        if (b.n !== 1 || b.first!.removed.length !== k) continue;
        if ((all.get(t)?.n ?? 0) < 2) continue; // 조건이 있어야만 하나로 정해지는 것
        if (t === startT && startOk) continue;
        cands.push({ target: t, cond, sol: b.first! });
      }
    }
  }
  if (!cands.length) return null;
  const c = rng.pick(cands);
  const p: ShapePuzzle = { kind: 'shape', w, h, sticks, k, target: c.target, ...(c.cond ? { cond: c.cond } : {}) };
  const grade = gradeMatch(p);
  if (!grade || grade.tier !== round) return null;
  return { p, sol: c.sol, grade, note: fig, explanation: shapeExplanation(p, c.sol) };
}

export const make: Maker = (round, rng, existing) => {
  const notes = existing.map((r) => r.meta?.note ?? '');
  const used = new Set(notes.map((n) => n.split('|')[0]));
  const usedSig = new Map<string, number>();
  for (const n of notes) for (const s of (n.split('|')[1] ?? '').split(',').filter(Boolean)) usedSig.set(s, (usedSig.get(s) ?? 0) + 1);
  const m = round <= 2 ? makeEq(round, rng, used, usedSig) : makeShape(round, rng, used);
  if (!m) return null;
  return {
    puzzle: m.p,
    solution: m.sol.sticks,
    grade: m.grade,
    explanation: m.explanation,
    meta: { source: 'generated', note: m.note },
  };
};
