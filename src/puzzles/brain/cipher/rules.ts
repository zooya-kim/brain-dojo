/**
 * 암호 규칙 엔진: 규칙 적용(enc)·되돌리기(dec), 한글 음절 조합, 규칙 모음(라이브러리) 전수 검사.
 * 한글 음절 = 0xAC00 + (초성*21 + 중성)*28 + 종성
 */
import type { CipherPuzzle, Op } from './types';

const A = 65;
const isUpper = (s: string) => /^[A-Z]+$/.test(s);
const mod = (a: number, m: number) => ((a % m) + m) % m;

// ── 한글 ─────────────────────────────────────────
const CHO_C = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG_C = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG_C = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
/** 기본 자음 14개의 초성 번호 (ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ) */
export const CHO_BASIC = [0, 2, 3, 5, 6, 7, 9, 11, 12, 14, 15, 16, 17, 18];
/** 같은 자음의 받침 번호 */
const JONG_OF_BASIC = [1, 4, 7, 8, 16, 17, 19, 21, 22, 23, 24, 25, 26, 27];
/** 기본 모음 10개 (ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ) 의 중성 번호 */
const JUNG_BASIC = [0, 2, 4, 6, 8, 12, 13, 17, 18, 20];
/** 받침 순환: 없음 ㄱ ㄴ ㄹ ㅁ ㅂ ㅇ */
const JONG_CYCLE = [0, 1, 4, 8, 16, 17, 21];
const VOWEL_MAPS: [number, number][][] = [
  [[0, 4], [8, 13], [1, 5], [2, 6], [12, 17]], // ㅏ↔ㅓ ㅗ↔ㅜ ㅐ↔ㅔ ㅑ↔ㅕ ㅛ↔ㅠ
  [[0, 8], [4, 13], [2, 12], [6, 17]], // ㅏ↔ㅗ ㅓ↔ㅜ ㅑ↔ㅛ ㅕ↔ㅠ
];

export interface Syl {
  cho: number;
  jung: number;
  jong: number;
}
export const isSyl = (ch: string) => {
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
};
export function split(ch: string): Syl {
  const x = ch.charCodeAt(0) - 0xac00;
  return { cho: Math.floor(x / 588), jung: Math.floor((x % 588) / 28), jong: x % 28 };
}
export const join = (s: Syl) => String.fromCharCode(0xac00 + (s.cho * 21 + s.jung) * 28 + s.jong);
const isKo = (s: string) => s.length > 0 && [...s].every(isSyl);

/** 음절마다 바꾸기. 하나라도 규칙을 쓸 수 없으면 null */
function mapSyl(s: string, f: (x: Syl) => Syl | null): string | null {
  if (!isKo(s)) return null;
  let out = '';
  for (const ch of s) {
    const r = f(split(ch));
    if (!r) return null;
    out += join(r);
  }
  return out;
}

function shiftIn(list: number[], x: number, k: number): number | null {
  const i = list.indexOf(x);
  return i < 0 ? null : list[mod(i + k, list.length)];
}

function vowelSwap(m: number, j: number): number {
  for (const [a, b] of VOWEL_MAPS[m]) {
    if (j === a) return b;
    if (j === b) return a;
  }
  return j;
}

function cjSwap(x: Syl): Syl | null {
  if (x.jong === 0) return x;
  const ci = CHO_BASIC.indexOf(x.cho), ji = JONG_OF_BASIC.indexOf(x.jong);
  if (ci < 0 || ji < 0) return null;
  return { cho: CHO_BASIC[ji], jung: x.jung, jong: JONG_OF_BASIC[ci] };
}

/** 음절 → 자모 낱자 (호환 자모) */
export function toJamo(s: string): string {
  let out = '';
  for (const ch of s) {
    const x = split(ch);
    out += CHO_C[x.cho] + JUNG_C[x.jung] + JONG_C[x.jong];
  }
  return out;
}

/** 자모 낱자 → 음절 (초성+중성[+종성]) */
export function fromJamo(s: string): string | null {
  const cs = [...s];
  let out = '';
  let i = 0;
  while (i < cs.length) {
    const cho = CHO_C.indexOf(cs[i]);
    const jung = i + 1 < cs.length ? JUNG_C.indexOf(cs[i + 1]) : -1;
    if (cho < 0 || jung < 0) return null;
    i += 2;
    let jong = 0;
    if (i < cs.length) {
      const j = JONG_C.indexOf(cs[i]);
      const nextIsVowel = i + 1 < cs.length && JUNG_C.includes(cs[i + 1]);
      if (j > 0 && !nextIsVowel) {
        jong = j;
        i++;
      }
    }
    out += join({ cho, jung, jong });
  }
  return out;
}

// ── 규칙 적용 ─────────────────────────────────────
const letters = (s: string, f: (x: number, i: number) => number) => (isUpper(s) ? [...s].map((c, i) => String.fromCharCode(A + mod(f(c.charCodeAt(0) - A, i), 26))).join('') : null);

export function enc(op: Op, s: string): string | null {
  switch (op.f) {
    case 'caesar': return letters(s, (x) => x + op.k);
    case 'atbash': return letters(s, (x) => 25 - x);
    case 'pos': return letters(s, (x, i) => x + op.k + op.s * i);
    case 'reverse': return s.length > 1 && (isUpper(s) || isKo(s)) ? [...s].reverse().join('') : null;
    case 'swap': {
      if (!(isUpper(s) || isKo(s)) || s.length < 2) return null;
      const c = [...s];
      for (let i = 0; i + 1 < c.length; i += 2) [c[i], c[i + 1]] = [c[i + 1], c[i]];
      return c.join('');
    }
    case 'num': return isUpper(s) ? [...s].map((c) => c.charCodeAt(0) - A + 1).join('-') : null;
    case 'cho': return mapSyl(s, (x) => {
      const c = shiftIn(CHO_BASIC, x.cho, op.k);
      return c === null ? null : { ...x, cho: c };
    });
    case 'vowel': return mapSyl(s, (x) => ({ ...x, jung: vowelSwap(op.m, x.jung) }));
    case 'jung': return mapSyl(s, (x) => {
      const j = shiftIn(JUNG_BASIC, x.jung, op.k);
      return j === null ? null : { ...x, jung: j };
    });
    case 'jong': return mapSyl(s, (x) => {
      const j = shiftIn(JONG_CYCLE, x.jong, op.k);
      return j === null ? null : { ...x, jong: j };
    });
    case 'cj': return mapSyl(s, cjSwap);
    case 'jamo': return isKo(s) ? [...toJamo(s)].reverse().join('') : null;
  }
}

export function dec(op: Op, s: string): string | null {
  switch (op.f) {
    case 'caesar': return letters(s, (x) => x - op.k);
    case 'pos': return letters(s, (x, i) => x - op.k - op.s * i);
    case 'cho': return enc({ f: 'cho', k: -op.k }, s);
    case 'jung': return enc({ f: 'jung', k: -op.k }, s);
    case 'jong': return enc({ f: 'jong', k: -op.k }, s);
    case 'num': {
      if (!/^\d+(-\d+)*$/.test(s)) return null;
      const xs = s.split('-').map(Number);
      return xs.every((x) => x >= 1 && x <= 26) ? xs.map((x) => String.fromCharCode(A + x - 1)).join('') : null;
    }
    case 'jamo': return fromJamo([...s].reverse().join(''));
    default: return enc(op, s); // atbash, reverse, swap, vowel, cj 는 자기 자신이 역
  }
}

export function encode(ops: Op[], s: string): string | null {
  let x: string | null = s;
  for (const op of ops) {
    if (x === null) return null;
    x = enc(op, x);
  }
  return x;
}
export function decode(ops: Op[], s: string): string | null {
  let x: string | null = s;
  for (let i = ops.length - 1; i >= 0; i--) {
    if (x === null) return null;
    x = dec(ops[i], x);
  }
  return x;
}

// ── 규칙 모음 (검증용) ─────────────────────────────
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const EN_BASE: Op[] = [...range(1, 25).map((k) => ({ f: 'caesar', k }) as Op), { f: 'atbash' }, { f: 'reverse' }, { f: 'swap' }];
const KO_BASE: Op[] = [
  ...range(1, 13).map((k) => ({ f: 'cho', k }) as Op),
  { f: 'vowel', m: 0 }, { f: 'vowel', m: 1 },
  ...range(1, 9).map((k) => ({ f: 'jung', k }) as Op),
  ...range(1, 6).map((k) => ({ f: 'jong', k }) as Op),
  { f: 'cj' }, { f: 'reverse' }, { f: 'swap' },
];

function buildLibrary(base: Op[], last: Op, extraSingles: Op[]): Op[][] {
  const out: Op[][] = [];
  for (const b of base) out.push([b]);
  out.push([last]);
  for (const e of extraSingles) out.push([e]);
  for (const a of base) for (const b of base) if (a.f !== b.f) out.push([a, b]);
  for (const b of base) out.push([b, last]);
  return out;
}
let EN_LIB: Op[][] | null = null;
let KO_LIB: Op[][] | null = null;
/** 길이 1 → 2 순서. 같은 길이 안에서는 위 목록 순서 (결정적) */
export function library(lang: 'en' | 'ko'): Op[][] {
  if (lang === 'en') {
    EN_LIB ??= buildLibrary(EN_BASE, { f: 'num' }, [...range(0, 25).map((k) => ({ f: 'pos', k, s: 1 }) as Op), ...range(0, 25).map((k) => ({ f: 'pos', k, s: -1 }) as Op)]);
    return EN_LIB;
  }
  KO_LIB ??= buildLibrary(KO_BASE, { f: 'jamo' }, []);
  return KO_LIB;
}

/** 규칙이 쓰는 '규칙 수' (자리마다 밀기·열쇠 단어는 2로 친다) */
export const ruleSize = (ops: Op[]) => ops.reduce((s, o) => s + (o.f === 'pos' ? 2 : 1), 0);

const AMBIGUOUS = '\u0000모호';

/**
 * 열쇠 단어 밀기(비즈네르, 열쇠 길이 2~3): 예시의 자리별 차이로 열쇠를 구해 푼다.
 * 맞는 열쇠가 없으면 [], 질문의 일부 자리 열쇠가 정해지지 않으면 [AMBIGUOUS].
 */
function keywordAnswers(examples: [string, string][], question: string): string[] {
  if (!isUpper(question) || !examples.every(([a, b]) => isUpper(a) && isUpper(b) && a.length === b.length)) return [];
  const out: string[] = [];
  for (const L of [2, 3]) {
    const key: (number | null)[] = new Array(L).fill(null);
    let ok = true;
    for (const [a, b] of examples) {
      for (let i = 0; i < a.length && ok; i++) {
        const d = mod(b.charCodeAt(i) - a.charCodeAt(i), 26);
        const r = i % L;
        if (key[r] === null) key[r] = d;
        else if (key[r] !== d) ok = false;
      }
    }
    if (!ok) continue;
    if (key.every((k) => k !== null && k === key[0])) continue; // 길이 1 (시저)와 같음
    let ans = '';
    for (let i = 0; i < question.length; i++) {
      const k = key[i % L];
      if (k === null) {
        ans = AMBIGUOUS;
        break;
      }
      ans += String.fromCharCode(A + mod(question.charCodeAt(i) - A - k, 26));
    }
    out.push(ans);
  }
  return out;
}

export interface Analysis {
  /** 예시와 맞는 규칙들 */
  rules: Op[][];
  /** 그 규칙들로 푼 서로 다른 답 */
  answers: string[];
  /** 가장 단순한 맞는 규칙 (없으면 null) */
  simplest: Op[] | null;
  /** 가장 단순한 규칙의 크기 (열쇠 단어만 맞으면 2) */
  minSize: number;
}

export function analyze(p: Pick<CipherPuzzle, 'lang' | 'examples' | 'question'>): Analysis {
  const rules: Op[][] = [];
  const answers = new Set<string>();
  for (const ops of library(p.lang)) {
    if (!p.examples.every(([a, b]) => encode(ops, a) === b)) continue;
    rules.push(ops);
    const ans = decode(ops, p.question);
    if (ans !== null) answers.add(ans);
  }
  let minSize = 99;
  let simplest: Op[] | null = null;
  for (const r of rules) {
    if (ruleSize(r) < minSize) {
      minSize = ruleSize(r);
      simplest = r;
    }
  }
  if (p.lang === 'en') {
    const kw = keywordAnswers(p.examples, p.question);
    for (const a of kw) answers.add(a);
    if (kw.length && minSize > 2) minSize = 2;
  }
  return { rules, answers: [...answers], simplest, minSize };
}
