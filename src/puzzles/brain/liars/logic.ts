/**
 * 참말·거짓말 논리: 진술 평가, 문장 만들기, 진리표 전수 검사, 사람 방식 풀이기.
 *
 * 풀이기 기법 (쉬운 것부터):
 *  - direct : 진술 하나만 보고 정해지는 사람 (말한 사람·언급된 사람 중 남은 경우가 하나로 좁혀짐)
 *  - count  : 문제에서 알려 준 거짓말쟁이 수로 나머지가 정해짐
 *  - case1  : 한 사람을 가정 → direct/count 만으로 모순 → 반대가 참
 *  - case2  : 한 사람을 가정 → case1 까지 써서 모순 → 반대가 참
 */
import { josa } from '../../../core/korean';
import type { LiarsPuzzle, Stmt } from './types';

// ── 평가 ─────────────────────────────────────────
/** h: 비트 i 가 1 이면 i번은 참말쟁이 */
export function evalStmt(s: Stmt, h: number, n: number): boolean {
  const H = (i: number) => ((h >> i) & 1) === 1;
  switch (s.k) {
    case 'is': return H(s.p) === s.honest;
    case 'same': return H(s.a) === H(s.b);
    case 'diff':
    case 'one': return H(s.a) !== H(s.b);
    case 'both': return H(s.a) === s.honest && H(s.b) === s.honest;
    case 'some': return H(s.a) === s.honest || H(s.b) === s.honest;
    case 'count': {
      let liars = 0;
      for (let i = 0; i < n; i++) if (!H(i)) liars++;
      return s.op === 'eq' ? liars === s.n : s.op === 'ge' ? liars >= s.n : liars <= s.n;
    }
    case 'if': return !evalStmt(s.c, h, n) || evalStmt(s.t, h, n);
  }
}

/** 진술의 참·거짓이 달려 있는 사람들 (bitmask) */
export function mentionMask(s: Stmt, n: number): number {
  switch (s.k) {
    case 'is': return 1 << s.p;
    case 'count': return (1 << n) - 1;
    case 'if': return mentionMask(s.c, n) | mentionMask(s.t, n);
    default: return (1 << s.a) | (1 << s.b);
  }
}

/** 중첩 조건문: 조건이나 결론이 한 사람에 대한 말이 아닌 조건문 */
export const isNested = (s: Stmt) => s.k === 'if' && (s.c.k !== 'is' || s.t.k !== 'is');

/** 진리표 전수 검사: 일관된 배정의 비트마스크 목록 (limit 개까지) */
export function consistentAssignments(p: LiarsPuzzle, limit = Infinity): number[] {
  const n = p.names.length;
  const out: number[] = [];
  for (let h = 0; h < 1 << n; h++) {
    if (p.liars !== null && n - popcount(h) !== p.liars) continue;
    let ok = true;
    for (let i = 0; i < n && ok; i++) if (evalStmt(p.stmts[i], h, n) !== (((h >> i) & 1) === 1)) ok = false;
    if (ok) {
      out.push(h);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function popcount(x: number): number {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

// ── 문장 ─────────────────────────────────────────
const NUM_WORD = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟'];
export const kindWord = (honest: boolean) => (honest ? '참말쟁이' : '거짓말쟁이');

/** speaker 가 한 말 s 를 문장으로. 자기 자신은 '나' */
export function stmtText(p: LiarsPuzzle, speaker: number, s: Stmt = p.stmts[speaker]): string {
  return `${sentence(p, speaker, s)}.`;
}

function words(p: LiarsPuzzle, speaker: number) {
  const nm = (i: number) => (i === speaker ? '나' : p.names[i]);
  return {
    plain: nm,
    top: (i: number) => (i === speaker ? '나는' : josa(p.names[i], '은', '는')),
    subj: (i: number) => (i === speaker ? '내가' : josa(p.names[i], '이', '가')),
    and: (i: number) => (i === speaker ? '나와' : josa(p.names[i], '과', '와')),
  };
}

function sentence(p: LiarsPuzzle, speaker: number, s: Stmt): string {
  const w = words(p, speaker);
  const u = p.unit;
  switch (s.k) {
    case 'is': return `${w.top(s.p)} ${kindWord(s.honest)}예요`;
    case 'same': return `${w.and(s.a)} ${w.top(s.b)} 같은 편이에요`;
    case 'diff': return `${w.and(s.a)} ${w.top(s.b)} 서로 다른 편이에요`;
    case 'one': return `${w.and(s.a)} ${w.plain(s.b)} 중 정확히 한 ${u}만 참말쟁이예요`;
    case 'both': return `${w.and(s.a)} ${w.top(s.b)} 둘 다 ${kindWord(s.honest)}예요`;
    case 'some': return `${w.and(s.a)} ${w.plain(s.b)} 중 적어도 한 ${josa(u, '은', '는')} ${kindWord(s.honest)}예요`;
    case 'count': {
      const q = `${NUM_WORD[s.n]} ${josa(u, '이에요', '예요')}`;
      return `우리 중 거짓말쟁이는 ${s.op === 'eq' ? '정확히 ' : s.op === 'ge' ? '적어도 ' : '많아야 '}${q}`;
    }
    case 'if': return `${condition(p, speaker, s.c)}, ${sentence(p, speaker, s.t)}`;
  }
}

function condition(p: LiarsPuzzle, speaker: number, s: Stmt): string {
  const w = words(p, speaker);
  const u = p.unit;
  switch (s.k) {
    case 'is': return `${w.subj(s.p)} ${kindWord(s.honest)}라면`;
    case 'same': return `${w.and(s.a)} ${w.subj(s.b)} 같은 편이라면`;
    case 'diff': return `${w.and(s.a)} ${w.subj(s.b)} 서로 다른 편이라면`;
    case 'one': return `${w.and(s.a)} ${w.plain(s.b)} 중 한 ${u}만 참말쟁이라면`;
    case 'both': return `${w.and(s.a)} ${w.subj(s.b)} 둘 다 ${kindWord(s.honest)}라면`;
    case 'some': return `${w.and(s.a)} ${w.plain(s.b)} 중 적어도 한 ${josa(u, '이', '가')} ${kindWord(s.honest)}라면`;
    case 'count': {
      const q = `${NUM_WORD[s.n]} ${u}`;
      return `우리 중 거짓말쟁이가 ${s.op === 'eq' ? `정확히 ${q}이라면` : s.op === 'ge' ? `${q} 이상이라면` : `${q} 이하라면`}`;
    }
    case 'if': return `${condition(p, speaker, s.c)}`; // 조건 안의 조건문은 만들지 않는다
  }
}

/** '세 명' 처럼 */
export const countWord = (p: LiarsPuzzle, k: number) => `${NUM_WORD[k]} ${p.unit}`;

// ── 사람 방식 풀이기 ─────────────────────────────
/** 아는 것: hm = 참말쟁이로 정해진 사람, lm = 거짓말쟁이로 정해진 사람 (bitmask) */
export interface Known {
  hm: number;
  lm: number;
}
export type Tech = 'direct' | 'count' | 'case1' | 'case2';
export const TECH_RANK: Record<Tech, number> = { direct: 0, count: 0, case1: 1, case2: 2 };

export interface Step {
  tech: Tech;
  who: number;
  /** true = 참말쟁이 */
  val: boolean;
  /** 근거 진술(말한 사람 번호). -1 = 문제에서 알려 준 거짓말쟁이 수 */
  via: number;
  /** 경우 나누기: 가정, 그 아래에서 이어진 추론, 모순이 난 곳 */
  assume?: { who: number; val: boolean; chain: Step[]; contra: number };
}

const setKnown = (k: Known, i: number, v: boolean): Known => (v ? { hm: k.hm | (1 << i), lm: k.lm } : { hm: k.hm, lm: k.lm | (1 << i) });

type Direct = { step: Step } | { contra: number } | null;

/** 진술 하나 / 알려 준 수 하나만으로 정해지는 것을 찾는다. 모순이 있으면 먼저 알린다. */
export function findDirect(p: LiarsPuzzle, k: Known): Direct {
  const n = p.names.length;
  const all = (1 << n) - 1;
  if (k.hm & k.lm) return { contra: -1 };
  const unknownAll = all & ~(k.hm | k.lm);
  // 알려 준 거짓말쟁이 수
  let countStep: Step | null = null;
  if (p.liars !== null) {
    const L = popcount(k.lm), H = popcount(k.hm);
    if (L > p.liars || H > n - p.liars) return { contra: -1 };
    if (unknownAll) {
      const first = lowestBit(unknownAll);
      if (L === p.liars) countStep = { tech: 'count', who: first, val: true, via: -1 };
      else if (H === n - p.liars) countStep = { tech: 'count', who: first, val: false, via: -1 };
    }
  }
  let best: { step: Step; unk: number } | null = null;
  for (let i = 0; i < n; i++) {
    const s = p.stmts[i];
    const scope = mentionMask(s, n) | (1 << i);
    const unk = scope & ~(k.hm | k.lm);
    const bits: number[] = [];
    for (let j = 0; j < n; j++) if ((unk >> j) & 1) bits.push(j);
    let andH = all, orH = 0, found = 0;
    for (let m = 0; m < 1 << bits.length; m++) {
      let h = k.hm;
      for (let b = 0; b < bits.length; b++) if ((m >> b) & 1) h |= 1 << bits[b];
      if (evalStmt(s, h, n) !== (((h >> i) & 1) === 1)) continue;
      found++;
      andH &= h;
      orH |= h;
    }
    if (!found) return { contra: i };
    if (!bits.length || (best && best.unk <= bits.length)) continue;
    // 모든 경우에 참말쟁이인 사람 / 모든 경우에 거짓말쟁이인 사람
    const forcedH = andH & unk, forcedL = unk & ~orH;
    // 말한 사람이 아닌 쪽을 먼저 (말한 사람이 알려진 경우의 자연스러운 순서)
    const pickFrom = (forcedH | forcedL) & ~(1 << i) || (forcedH | forcedL);
    if (!pickFrom) continue;
    const who = lowestBit(pickFrom);
    best = { step: { tech: 'direct', who, val: ((forcedH >> who) & 1) === 1, via: i }, unk: bits.length };
  }
  if (best) return { step: best.step };
  if (countStep) return { step: countStep };
  return null;
}

const lowestBit = (x: number) => 31 - Math.clz32(x & -x);

interface Closure {
  known: Known;
  steps: Step[];
  contra: number | null;
}

/** depth 0: direct/count 만, depth 1: case1 까지 써서 더 이상 진행이 없을 때까지 */
function closure(p: LiarsPuzzle, start: Known, depth: number): Closure {
  let k = start;
  const steps: Step[] = [];
  for (;;) {
    const d = findDirect(p, k);
    if (d && 'contra' in d) return { known: k, steps, contra: d.contra };
    let st: Step | null = d ? d.step : null;
    if (!st && depth >= 1) st = findCase(p, k, 1);
    if (!st) return { known: k, steps, contra: null };
    steps.push(st);
    k = setKnown(k, st.who, st.val);
  }
}

/** 경우 나누기: depth 1 = 가정 후 direct 만, depth 2 = 가정 후 case1 까지 */
function findCase(p: LiarsPuzzle, k: Known, depth: 1 | 2): Step | null {
  const n = p.names.length;
  let best: { step: Step; len: number } | null = null;
  for (let x = 0; x < n; x++) {
    if (((k.hm | k.lm) >> x) & 1) continue;
    for (const v of [true, false]) {
      const r = closure(p, setKnown(k, x, v), depth - 1);
      if (r.contra === null) continue;
      const len = r.steps.length;
      if (!best || len < best.len) {
        best = { len, step: { tech: depth === 1 ? 'case1' : 'case2', who: x, val: !v, via: r.contra, assume: { who: x, val: v, chain: r.steps, contra: r.contra } } };
      }
    }
  }
  return best ? best.step : null;
}

/** 지금 아는 것에서 다음 한 수 (가장 쉬운 기법 우선) */
export function nextStep(p: LiarsPuzzle, k: Known): Step | { contra: number } | null {
  const d = findDirect(p, k);
  if (d) return 'contra' in d ? { contra: d.contra } : d.step;
  return findCase(p, k, 1) ?? findCase(p, k, 2);
}

export interface SolveResult {
  steps: Step[];
  solved: boolean;
  known: Known;
}

export function solve(p: LiarsPuzzle, start: Known = { hm: 0, lm: 0 }): SolveResult {
  const n = p.names.length;
  const all = (1 << n) - 1;
  let k = start;
  const steps: Step[] = [];
  while (((k.hm | k.lm) & all) !== all) {
    const st = nextStep(p, k);
    if (!st || 'contra' in st) return { steps, solved: false, known: k };
    steps.push(st);
    k = setKnown(k, st.who, st.val);
  }
  return { steps, solved: true, known: k };
}

export { setKnown };
