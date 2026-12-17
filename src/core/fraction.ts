/**
 * 정확한 분수 계산 (부동소수점 오차 없음). 퍼즐 수치는 작으므로 number 로 충분하고,
 * 분자·분모가 안전 정수 범위를 넘으면 예외를 던진다.
 */
export interface Frac {
  readonly n: number;
  readonly d: number; // 항상 > 0
}

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

export function frac(n: number, d = 1): Frac {
  if (d === 0) throw new RangeError('분모 0');
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new RangeError('범위 초과');
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
}

export const add = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d);
/** 0으로 나누면 null */
export const div = (a: Frac, b: Frac): Frac | null => (b.n === 0 ? null : frac(a.n * b.d, a.d * b.n));
export const eq = (a: Frac, b: Frac) => a.n === b.n && a.d === b.d;
export const isInt = (a: Frac) => a.d === 1;
export const toNumber = (a: Frac) => a.n / a.d;
export const fracToString = (a: Frac) => (a.d === 1 ? `${a.n}` : `${a.n}/${a.d}`);

/**
 * 사람이 입력한 수를 분수로 읽는다. 실패하면 null.
 * 받는 형식: 정수 "12", 음수 "-3", 분수 "3/8", 대분수 "1 1/2", 소수 "0.375", 백분율 "37.5%".
 * 전각 숫자·슬래시, 공백은 정리한다.
 */
export function parseFrac(input: string): Frac | null {
  const s = normalizeAscii(input).trim().replace(/\s+/g, ' ');
  if (!s) return null;
  try {
    let m = /^(-?)(\d+) (\d+)\/(\d+)$/.exec(s);
    if (m) {
      const sign = m[1] ? -1 : 1;
      return frac(sign * (Number(m[2]) * Number(m[4]) + Number(m[3])), Number(m[4]));
    }
    m = /^(-?\d+)\s?\/\s?(\d+)$/.exec(s);
    if (m) return frac(Number(m[1]), Number(m[2]));
    m = /^(-?)(\d*)\.(\d+)(%?)$/.exec(s) ?? /^(-?)(\d+)()(%?)$/.exec(s);
    if (m) {
      const sign = m[1] ? -1 : 1;
      const dec = m[3] ?? '';
      const n = Number((m[2] || '0') + dec);
      let f = frac(sign * n, 10 ** dec.length);
      if (m[4]) f = frac(f.n, f.d * 100);
      return f;
    }
  } catch {
    return null;
  }
  return null;
}

/** 전각 숫자·기호를 반각으로 (아이폰 한글 자판 대응) */
export function normalizeAscii(s: string): string {
  return s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[／]/g, '/')
    .replace(/[－−–]/g, '-')
    .replace(/[．]/g, '.')
    .replace(/[％]/g, '%')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[＋]/g, '+')
    .replace(/[×＊]/g, '*')
    .replace(/[÷]/g, '/');
}
