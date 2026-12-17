/**
 * 수열·규칙 검증·등급 (퍼즐 JSON 만으로 결정).
 *  num    : 규칙 라이브러리(families.ts)에서 보이는 항에 맞는 모든 규칙이 같은 답을 내야 유일.
 *           등급 = 맞는 규칙 중 가장 단순한 것의 tier (1 단일 규칙 / 2 규칙 2개 교차 / 3 규칙 2개 겹침)
 *  sym    : 글자(순서 번호)와 수를 각각 수열로 보고 같은 방식으로 검사. 등급 4 (문자 규칙 혼합)
 *  matrix : 속성별 가로줄 규칙으로 빈칸을 예측, 보기 중 딱 하나만 맞아야 유일.
 *           등급 = 바뀌는 속성 수 (2개 → 3, 3개 이상 → 4)
 */
import { normalizeAscii } from '../../../core/fraction';
import type { Round } from '../../../core/types';
import { normalizeText } from '../common/answer';
import { FAMILIES, type Family, predict } from './families';
import { analyzeMatrix } from './matrix';
import type { SeqPuzzle } from './types';

export const KO = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ';
export const EN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const alphabetOf = (a: 'ko' | 'en') => (a === 'ko' ? KO : EN);

export function parseSym(t: string, alphabet: 'ko' | 'en'): { l: number; n: number | null } | null {
  const al = alphabetOf(alphabet);
  const s = normalizeAscii(t).trim().toUpperCase();
  const m = /^(\S)\s*(-?\d+)?$/u.exec(s);
  if (!m) return null;
  const l = al.indexOf(m[1]) + 1;
  if (l < 1) return null;
  return { l, n: m[2] !== undefined ? Number(m[2]) : null };
}

export interface SeqAnalysis {
  answer: string | null;
  /** 가능한 답의 수 (2 로 자름) */
  count: number;
  tier: Round | null;
  hardest: string;
  score: number;
}

const bad = (count = 0): SeqAnalysis => ({ answer: null, count, tier: null, hardest: 'none', score: 0 });

function simplest(fams: Family[]): Family {
  return [...fams].sort((a, b) => a.tier - b.tier || FAMILIES.indexOf(a) - FAMILIES.indexOf(b))[0];
}

/** 한 수열의 빈칸 예측: 하나로 정해지면 [값, 가장 단순한 규칙] */
function track(terms: (number | null)[], ok: (v: number) => boolean = () => true): { count: number; value?: number; fam?: Family } {
  const preds = [...predict(terms).entries()].filter(([v]) => ok(v));
  if (preds.length !== 1) return { count: Math.min(preds.length, 2) };
  return { count: 1, value: preds[0][0], fam: simplest(preds[0][1]) };
}

const cache = new Map<string, SeqAnalysis>();

export function analyze(p: SeqPuzzle): SeqAnalysis {
  const key = JSON.stringify(p.kind === 'matrix' ? [p.cells, p.options] : p.terms);
  const hit = cache.get(key);
  if (hit) return hit;
  const r = analyzeRaw(p);
  if (cache.size > 300) cache.clear();
  cache.set(key, r);
  return r;
}

function analyzeRaw(p: SeqPuzzle): SeqAnalysis {
  if (p.kind === 'num') {
    if (p.terms.filter((v) => v === null).length !== 1 || p.terms.length < 6) return bad();
    const t = track(p.terms);
    if (t.count !== 1) return bad(t.count);
    const f = t.fam!;
    const mid = p.terms[p.terms.length - 1] !== null;
    const mag = Math.max(...p.terms.map((v) => Math.abs(v ?? 0)));
    return { answer: String(t.value), count: 1, tier: f.tier, hardest: f.id, score: FAMILIES.indexOf(f) + (mid ? 3 : 0) + Math.min(5, String(mag).length) };
  }
  if (p.kind === 'sym') {
    const n = p.terms.length;
    if (p.terms[n - 1] !== null || p.terms.slice(0, -1).some((t) => t === null)) return bad();
    const parsed = p.terms.slice(0, -1).map((t) => parseSym(t!, p.alphabet));
    if (parsed.some((x) => !x)) return bad();
    const N = alphabetOf(p.alphabet).length;
    const lt = track([...parsed.map((x) => x!.l), null], (v) => v >= 1 && v <= N);
    if (lt.count !== 1) return bad(lt.count);
    const withNum = parsed.every((x) => x!.n !== null);
    if (!withNum && parsed.some((x) => x!.n !== null)) return bad();
    let ans = alphabetOf(p.alphabet)[lt.value! - 1];
    let score = 10 + lt.fam!.tier * 3;
    let hardest = `letters-${lt.fam!.id}`;
    if (withNum) {
      const nt = track([...parsed.map((x) => x!.n!), null]);
      if (nt.count !== 1) return bad(nt.count);
      ans += String(nt.value);
      score += 5 + nt.fam!.tier * 2;
      hardest = `${hardest}+num-${nt.fam!.id}`;
    }
    return { answer: ans, count: 1, tier: 4, hardest, score };
  }
  const m = analyzeMatrix(p.cells, p.options);
  if (!m.predicted) return bad(2);
  if (m.matches.length !== 1) return bad(Math.min(m.matches.length, 2));
  const v = m.varying.length;
  const tier: Round | null = v === 2 ? 3 : v >= 3 ? 4 : null;
  const w = Object.values(m.rules).reduce((s, r) => s + (r === 'const' ? 0 : r === 'prog' ? 2 : 3), 0);
  return { answer: String(m.matches[0]), count: 1, tier, hardest: `matrix-${v}`, score: w + v * 2 };
}

/** 입력한 답을 정답 문자열과 비교할 수 있게 정리 */
export function normalizeAnswer(p: SeqPuzzle, v: string): string {
  if (p.kind === 'matrix') return v.trim();
  if (p.kind === 'num') return normalizeAscii(v).replace(/\s+/g, '').replace(/^\+/, '');
  return normalizeText(v).toUpperCase();
}

export function isCorrectSeq(p: SeqPuzzle, v: string): boolean {
  const a = analyze(p).answer;
  return a !== null && normalizeAnswer(p, v) === normalizeAnswer(p, a);
}
