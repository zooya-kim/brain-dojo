/** 표본공간 나열 도구 (모든 답은 이것으로 직접 세어 구한다) */
import { add, type Frac, frac, fracToString, mul, toNumber } from '../../../core/fraction';

/** 1..m 에서 n 번 고른 모든 순서쌍 */
export function tuples(m: number, n: number): number[][] {
  let out: number[][] = [[]];
  for (let i = 0; i < n; i++) {
    const next: number[][] = [];
    for (const t of out) for (let v = 1; v <= m; v++) next.push([...t, v]);
    out = next;
  }
  return out;
}

/** 배열의 모든 순열 */
export function perms<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr.slice()];
  const out: T[][] = [];
  arr.forEach((x, i) => {
    for (const rest of perms([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

/** 배열에서 k 개를 고르는 모든 조합 (순서 무시) */
export function combos<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [h, ...t] = arr;
  return [...combos(t, k - 1).map((c) => [h, ...c]), ...combos(t, k)];
}

/** 서로 다른 두 개를 순서 있게 고르는 모든 경우 */
export function orderedPairs<T>(arr: T[]): [T, T][] {
  const out: [T, T][] = [];
  arr.forEach((a, i) => arr.forEach((b, j) => i !== j && out.push([a, b])));
  return out;
}

export const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** 같은 확률 표본공간에서 확률 */
export function countProb<T>(space: T[], ok: (x: T) => boolean): { value: Frac; fav: number; tot: number } {
  const fav = space.filter(ok).length;
  return { value: frac(fav, space.length), fav, tot: space.length };
}

/** 같은 확률 표본공간에서 조건부확률 P(B | A) */
export function condProb<T>(space: T[], a: (x: T) => boolean, b: (x: T) => boolean): { value: Frac; fav: number; tot: number } | null {
  const A = space.filter(a);
  if (!A.length) return null;
  const fav = A.filter(b).length;
  return { value: frac(fav, A.length), fav, tot: A.length };
}

/** 가중 표본공간: [가중치, 결과] 목록 */
export type Weighted<T> = { w: Frac; x: T }[];

export function wsum<T>(space: Weighted<T>, ok: (x: T) => boolean = () => true): Frac {
  return space.reduce((s, o) => (ok(o.x) ? add(s, o.w) : s), frac(0));
}

/** 가중 기댓값 */
export function wexp<T>(space: Weighted<T>, val: (x: T) => number): Frac {
  return space.reduce((s, o) => add(s, mul(o.w, frac(val(o.x)))), frac(0));
}

export const fs = fracToString;
/** 소수 근삿값 (해설용) */
export const approx = (f: Frac, digits = 3) => Number(toNumber(f).toFixed(digits)).toString();
export const pct = (f: Frac) => `${Number((toNumber(f) * 100).toFixed(1))}%`;

/** 수 이름 (두 개, 세 명 …) */
export const KN = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];

export const NAMES = ['민준', '서연', '지호', '하린', '도윤', '수아', '시우', '지유', '예준', '채아', '현우', '나연'];

/** 'fav/tot' 과 약분한 값 (약분해도 같으면 한 번만): '15/36 = 5/12', '3/7' */
export const ratio = (fav: number, tot: number, v: Frac) => (fav === v.n && tot === v.d ? `${fav}/${tot}` : `${fav}/${tot} = ${fracToString(v)}`);
