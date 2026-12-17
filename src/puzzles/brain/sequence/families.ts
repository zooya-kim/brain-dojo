/**
 * 수열 규칙 라이브러리 (순수 TS). 각 규칙은 보이는 항에 맞춰 보고(fit), 맞으면 다음 항을 내놓는다.
 * 유일성: 보이는 항에 맞는 모든 규칙이 같은 답을 내야 한다 (predict 참고).
 * 등급: 맞는 규칙 가운데 가장 단순한 것의 tier (규칙 1개 = 1, 2개 교차 = 2, 2개 겹침 = 3).
 */
export interface Family {
  id: string;
  tier: 1 | 2 | 3;
  /** 이 길이 이상일 때만 맞춰 본다 (매개변수보다 검사할 항이 더 있어야 의미가 있다) */
  minLen: number;
  /** s 전체가 이 규칙을 따르면 가능한 다음 항들, 아니면 [] */
  ext(s: number[]): number[];
}

const MAXV = 1_000_000;
const okv = (v: number) => Number.isSafeInteger(v) && Math.abs(v) <= MAXV;
export const diffs = (s: number[]) => s.slice(1).map((v, i) => v - s[i]);
const allEq = (a: number[]) => a.every((v) => v === a[0]);
const one = (v: number) => (okv(v) ? [v] : []);

/** 비 r = p/q 로 매번 곱하는 수열 (정수만) */
function geoNext(s: number[], minAbsRatio = 1): number[] {
  if (s.length < 3 || s.some((v) => v === 0)) return [];
  const p = s[1];
  const q = s[0];
  if (p === q || p === -q) return [];
  for (let i = 1; i + 1 < s.length; i++) if (s[i + 1] * q !== s[i] * p) return [];
  if (Math.abs(p / q) < minAbsRatio && minAbsRatio > 1) return [];
  const nx = (s[s.length - 1] * p) / q;
  return Number.isInteger(nx) ? one(nx) : [];
}
function arithNext(s: number[]): number[] {
  if (s.length < 3) return [];
  const d = diffs(s);
  return allEq(d) && d[0] !== 0 ? one(s[s.length - 1] + d[0]) : [];
}
function constNext(s: number[]): number[] {
  return s.length >= 3 && allEq(s) ? [s[0]] : [];
}
const digitSum = (v: number) => String(Math.abs(v)).split('').reduce((a, c) => a + Number(c), 0);

export const FAMILIES: Family[] = [
  { id: 'arith', tier: 1, minLen: 3, ext: arithNext },
  { id: 'geo', tier: 1, minLen: 3, ext: (s) => geoNext(s) },
  {
    id: 'quad',
    tier: 1,
    minLen: 4,
    ext(s) {
      const d = diffs(s);
      const dd = diffs(d);
      return allEq(dd) && dd[0] !== 0 ? one(s[s.length - 1] + d[d.length - 1] + dd[0]) : [];
    },
  },
  {
    id: 'alt2',
    tier: 1,
    minLen: 5,
    ext(s) {
      const d = diffs(s);
      if (d[0] === d[1]) return [];
      for (let i = 2; i < d.length; i++) if (d[i] !== d[i - 2]) return [];
      return one(s[s.length - 1] + d[d.length - 2]);
    },
  },
  {
    id: 'fib',
    tier: 1,
    minLen: 4,
    ext(s) {
      if (s.every((v) => v === 0)) return [];
      for (let i = 2; i < s.length; i++) if (s[i] !== s[i - 1] + s[i - 2]) return [];
      return one(s[s.length - 1] + s[s.length - 2]);
    },
  },
  {
    // n³ ± c (n 은 연속된 자연수)
    id: 'cube',
    tier: 1,
    minLen: 4,
    ext(s) {
      const out: number[] = [];
      for (let b = 0; b <= 12; b++) {
        const c = s[0] - b ** 3;
        if (s.every((v, i) => v === (b + i) ** 3 + c)) out.push((b + s.length) ** 3 + c);
      }
      return out.filter(okv);
    },
  },
  {
    // a(n) = k·a(n−1) + c
    id: 'muladd',
    tier: 2,
    minLen: 4,
    ext(s) {
      const d = diffs(s);
      if (d[0] === 0 || d[1] % d[0] !== 0) return [];
      const k = d[1] / d[0];
      if (Math.abs(k) < 2) return [];
      const c = s[1] - k * s[0];
      if (c === 0) return [];
      for (let i = 1; i < s.length; i++) if (s[i] !== k * s[i - 1] + c) return [];
      return one(k * s[s.length - 1] + c);
    },
  },
  {
    // 두 수열이 번갈아 끼어 있음 (각각 등차·등비·상수)
    id: 'inter',
    tier: 2,
    minLen: 6,
    ext(s) {
      const a = s.filter((_, i) => i % 2 === 0);
      const b = s.filter((_, i) => i % 2 === 1);
      const fit = (x: number[]) => [...arithNext(x), ...geoNext(x), ...constNext(x)];
      const fa = fit(a);
      const fb = fit(b);
      if (!fa.length || !fb.length) return [];
      return s.length % 2 === 0 ? fa : fb;
    },
  },
  {
    // ×k 와 +c 가 번갈아
    id: 'altops',
    tier: 2,
    minLen: 5,
    ext(s) {
      const out: number[] = [];
      for (const phase of [0, 1]) {
        // phase 0: 첫 연산이 ×k, phase 1: 첫 연산이 +c
        const mi = phase;
        const ai = 1 - phase;
        if (s[mi] === 0 || s[mi + 1] % s[mi] !== 0) continue;
        const k = s[mi + 1] / s[mi];
        const c = s[ai + 1] - s[ai];
        if (Math.abs(k) < 2 || c === 0) continue;
        let ok = true;
        for (let i = 0; i + 1 < s.length && ok; i++) ok = (i % 2 === phase ? s[i] * k : s[i] + c) === s[i + 1];
        if (!ok) continue;
        const i = s.length - 1;
        out.push(i % 2 === phase ? s[i] * k : s[i] + c);
      }
      return out.filter(okv);
    },
  },
  {
    // a(n) = a(n−1) + (a(n−1)의 각 자리 숫자의 합)
    id: 'digsum',
    tier: 2,
    minLen: 4,
    ext(s) {
      if (s.some((v) => v < 0)) return [];
      for (let i = 1; i < s.length; i++) if (s[i] !== s[i - 1] + digitSum(s[i - 1])) return [];
      const l = s[s.length - 1];
      return one(l + digitSum(l));
    },
  },
  {
    // 차가 등비 (|비| ≥ 2)
    id: 'diffgeo',
    tier: 3,
    minLen: 5,
    ext(s) {
      const d = diffs(s);
      const nd = geoNext(d, 2);
      return nd.length ? one(s[s.length - 1] + nd[0]) : [];
    },
  },
  {
    id: 'cubic',
    tier: 3,
    minLen: 5,
    ext(s) {
      const d = diffs(s);
      const dd = diffs(d);
      const ddd = diffs(dd);
      return allEq(ddd) && ddd[0] !== 0 ? one(s[s.length - 1] + d[d.length - 1] + dd[dd.length - 1] + ddd[0]) : [];
    },
  },
  {
    // a(n) = a(n−1) + a(n−2) + c
    id: 'fibc',
    tier: 3,
    minLen: 5,
    ext(s) {
      const c = s[2] - s[1] - s[0];
      if (c === 0) return [];
      for (let i = 2; i < s.length; i++) if (s[i] !== s[i - 1] + s[i - 2] + c) return [];
      return one(s[s.length - 1] + s[s.length - 2] + c);
    },
  },
  {
    id: 'trib',
    tier: 3,
    minLen: 5,
    ext(s) {
      for (let i = 3; i < s.length; i++) if (s[i] !== s[i - 1] + s[i - 2] + s[i - 3]) return [];
      return one(s[s.length - 1] + s[s.length - 2] + s[s.length - 3]);
    },
  },
  {
    // a(n) = k·a(n−1) + e(n), e 가 등차로 변함 (×2 하고 +1, +2, +3 …)
    id: 'muladdn',
    tier: 3,
    minLen: 5,
    ext(s) {
      const out: number[] = [];
      for (const k of [2, 3, -2]) {
        const e = s.slice(1).map((v, i) => v - k * s[i]);
        const de = diffs(e);
        if (allEq(de) && de[0] !== 0) out.push(k * s[s.length - 1] + e[e.length - 1] + de[0]);
      }
      return out.filter(okv);
    },
  },
];

export const familyOf = (id: string) => FAMILIES.find((f) => f.id === id)!;

export interface Prediction {
  /** 가능한 답 → 그 답을 내는 규칙들 */
  answers: Map<number, Family[]>;
}

/**
 * 빈칸(null) 하나에 들어갈 수 있는 값을 모든 규칙으로 찾는다.
 * 마지막 칸이면 보이는 항으로 다음 항을 예측하고, 가운데 칸이면 후보 값을 넣어 보며 전체에 맞는 규칙을 찾는다.
 */
export function predict(terms: (number | null)[], families: Family[] = FAMILIES): Map<number, Family[]> {
  const m = terms.indexOf(null);
  const out = new Map<number, Family[]>();
  const addTo = (v: number, f: Family) => {
    const l = out.get(v) ?? [];
    if (!l.includes(f)) l.push(f);
    out.set(v, l);
  };
  if (m < 0 || terms.indexOf(null, m + 1) >= 0) return out;
  const vis = terms.filter((v): v is number => v !== null);
  if (m === terms.length - 1) {
    for (const f of families) if (vis.length >= f.minLen) for (const v of f.ext(vis)) addTo(v, f);
    return out;
  }
  const lo = Math.min(...vis);
  const hi = Math.max(...vis);
  const span = hi - lo;
  if (span > 2000) return out;
  for (let x = lo - 2 * span - 20; x <= hi + 2 * span + 20; x++) {
    const full = terms.map((v) => (v === null ? x : v));
    for (const f of families) if (full.length >= f.minLen && f.ext(full).length) addTo(x, f);
  }
  return out;
}
