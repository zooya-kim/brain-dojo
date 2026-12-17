/**
 * 숫자 연산 퍼즐의 계산 핵심 (순수 TS, 브라우저·Node 공용).
 *  - parseExpr: 사람이 입력한 식을 정확한 분수로 계산 (재귀 하강 파서)
 *  - checkExpr: 숫자 사용·결과를 따져 한국어 안내문을 만든다
 *  - solve: 모든 식을 만들어 보고, 정규화해서 "서로 다른 해"를 센다
 */
import { add, div, eq, type Frac, frac, fracToString, isInt, mul, normalizeAscii, sub } from '../../../core/fraction';
import { josa } from '../../../core/korean';

// ───────────────────────── 파서 ─────────────────────────

type Tok = { t: 'num'; v: number; pos: number } | { t: 'op'; v: '+' | '-' | '*' | '/'; pos: number } | { t: '('; pos: number } | { t: ')'; pos: number };

export type ParseResult =
  | { ok: true; value: Frac; used: number[] }
  /** incomplete: 아직 쓰는 중으로 보이는 오류 (끝이 덜 됨) */
  | { ok: false; msg: string; incomplete?: boolean };

/** 입력 정리: 전각·×·÷ → 반각, x/X → * */
export function normalizeExpr(s: string): string {
  return normalizeAscii(s).replace(/[xX✕⨉]/g, '*').replace(/[·∙]/g, '*').replace(/[:]/g, '/');
}

function tokenize(src: string): Tok[] | { msg: string } {
  const s = normalizeExpr(src);
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9]/.test(s[j])) j++;
      if (s[j] === '.') return { msg: '소수점은 쓸 수 없어요. 주어진 수만 쓰세요.' };
      out.push({ t: 'num', v: Number(s.slice(i, j)), pos: i });
      i = j;
      continue;
    }
    if (c === '+' || c === '-' || c === '*' || c === '/') out.push({ t: 'op', v: c, pos: i });
    else if (c === '(' || c === '[' || c === '{') out.push({ t: '(', pos: i });
    else if (c === ')' || c === ']' || c === '}') out.push({ t: ')', pos: i });
    else return { msg: `‘${c}’ 기호는 쓸 수 없어요. + − × ÷ 와 괄호만 쓸 수 있어요.` };
    i++;
  }
  return out;
}

/**
 * 식을 계산한다. 숫자 이어 붙이기·암묵적 곱셈·음수 부호는 받지 않는다.
 * 문법: expr := term (('+'|'-') term)* ; term := factor (('*'|'/') factor)* ; factor := num | '(' expr ')'
 */
export function parseExpr(src: string): ParseResult {
  const toks = tokenize(src);
  if (!Array.isArray(toks)) return { ok: false, msg: toks.msg };
  if (!toks.length) return { ok: false, msg: '식을 입력하세요.', incomplete: true };
  let i = 0;
  const used: number[] = [];
  class Fail {
    constructor(public msg: string, public incomplete = false) {}
  }
  const factor = (): Frac => {
    const t = toks[i];
    if (!t) throw new Fail('식이 덜 끝났어요.', true);
    if (t.t === 'num') {
      i++;
      used.push(t.v);
      const nx = toks[i];
      if (nx && nx.t === '(') throw new Fail('곱하기 기호(×)를 빠뜨렸어요. 괄호 앞에도 ×를 써 주세요.');
      return frac(t.v);
    }
    if (t.t === '(') {
      i++;
      const v = expr();
      const c = toks[i];
      if (!c) throw new Fail('닫는 괄호가 없어요.', true);
      if (c.t !== ')') throw new Fail('괄호가 맞지 않아요.');
      i++;
      const nx = toks[i];
      if (nx && (nx.t === 'num' || nx.t === '(')) throw new Fail('곱하기 기호(×)를 빠뜨렸어요. 괄호 뒤에도 ×를 써 주세요.');
      return v;
    }
    if (t.t === 'op' && t.v === '-' ) throw new Fail('음수 부호는 쓸 수 없어요. 빼기는 두 수 사이에만 써 주세요.');
    if (t.t === ')') throw new Fail('괄호가 맞지 않아요.');
    throw new Fail('연산 기호가 연달아 나왔어요.');
  };
  const term = (): Frac => {
    let v = factor();
    for (;;) {
      const t = toks[i];
      if (!t || t.t !== 'op' || (t.v !== '*' && t.v !== '/')) return v;
      i++;
      const r = factor();
      if (t.v === '*') v = mul(v, r);
      else {
        const q = div(v, r);
        if (!q) throw new Fail('0으로 나누게 돼요.');
        v = q;
      }
    }
  };
  const expr = (): Frac => {
    let v = term();
    for (;;) {
      const t = toks[i];
      if (!t || t.t !== 'op' || (t.v !== '+' && t.v !== '-')) return v;
      i++;
      const r = term();
      v = t.v === '+' ? add(v, r) : sub(v, r);
    }
  };
  try {
    const v = expr();
    if (i < toks.length) {
      const t = toks[i];
      if (t.t === ')') return { ok: false, msg: '여는 괄호 없이 닫는 괄호가 나왔어요.' };
      if (t.t === 'num') return { ok: false, msg: '숫자를 이어 붙일 수 없어요. 숫자 사이에 연산 기호를 넣어 주세요.' };
      return { ok: false, msg: '식을 끝까지 읽지 못했어요.' };
    }
    return { ok: true, value: v, used };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, msg: e.msg, incomplete: e.incomplete };
    return { ok: false, msg: '수가 너무 커요.' };
  }
}

const countMap = (xs: number[]) => {
  const m = new Map<number, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
};

export type CheckResult =
  | { status: 'empty' }
  | { status: 'error'; msg: string; incomplete?: boolean }
  | { status: 'wrong'; msg: string; value: Frac }
  | { status: 'ok'; value: Frac };

const HAN_TIMES = ['', '한', '두', '세', '네', '다섯', '여섯'];

/** 숫자 사용·결과까지 검사하고 화면에 보여 줄 안내문을 만든다 (오답으로 세지 않는 실시간 검사) */
export function checkExpr(src: string, nums: number[], target: number): CheckResult {
  if (!src.trim()) return { status: 'empty' };
  const r = parseExpr(src);
  if (!r.ok) return { status: 'error', msg: r.msg, incomplete: r.incomplete };
  const want = countMap(nums);
  const got = countMap(r.used);
  for (const [n, c] of got) {
    const w = want.get(n) ?? 0;
    if (w === 0) return { status: 'error', msg: `${josa(String(n), '은', '는')} 주어진 수가 아니에요.` };
    if (c > w) {
      if (w === 1) return { status: 'error', msg: `${josa(String(n), '을', '를')} ${HAN_TIMES[c] ?? c} 번 썼어요. 한 번만 쓸 수 있어요.` };
      return { status: 'error', msg: `${josa(String(n), '은', '는')} ${HAN_TIMES[w] ?? w} 번만 쓸 수 있어요.` };
    }
  }
  const missing: number[] = [];
  for (const [n, w] of want) for (let k = (got.get(n) ?? 0); k < w; k++) missing.push(n);
  if (missing.length) {
    const list = [...new Set(missing)].join(', ');
    return { status: 'error', msg: `${josa(list, '이', '가')} 빠졌어요.`, incomplete: true };
  }
  if (r.value.n !== target || r.value.d !== 1) {
    const vs = fracToString(r.value);
    return { status: 'wrong', msg: `결과가 ${josa(vs, '이에요', '예요')}. 목표는 ${target}입니다.`, value: r.value };
  }
  return { status: 'ok', value: r.value };
}

export function isCorrectExpr(src: string, nums: number[], target: number): boolean {
  return checkExpr(src, nums, target).status === 'ok';
}

// ───────────────────────── 해 찾기 ─────────────────────────

/** 이 값보다 큰(절댓값) 중간값을 "큰 중간값"으로 본다 */
export const BIG = 100;

interface Node {
  v: Frac;
  /** 정규화된 구조(값의 절댓값 기준)와 부호 */
  kind: 'leaf' | 'sum' | 'prod';
  key: string;
  neg: boolean;
  terms?: string[]; // 'sum': '+k' / '-k' (정렬)
  num?: string[]; // 'prod'
  den?: string[];
  /** 정수만 거치는 표현이 있다 */
  ff: boolean;
  /** 정수만 거치고 중간값이 모두 |x| ≤ BIG 인 표현이 있다 */
  easy: boolean;
  /** 대표 식 (easy > ff > 아무것 순으로 고른 것) */
  expr: string;
  prec: number; // 1 합, 2 곱, 3 원자
  /** 대표 식을 계산하는 단계 (해설용) */
  steps: string[];
  /** 마지막 연산과 두 피연산자 값 */
  top?: { op: '+' | '-' | '×' | '÷'; a: Frac; b: Frac };
  /** 처음 나오는 정수가 아닌 중간값 */
  firstFrac: Frac | null;
}

const leaf = (n: number): Node => ({ v: frac(n), kind: 'leaf', key: String(n), neg: false, ff: true, easy: n <= BIG, expr: String(n), prec: 3, steps: [], firstFrac: null });

const flipSign = (t: string) => (t[0] === '+' ? '-' : '+') + t.slice(1);

function sumTerms(a: Node): string[] {
  if (a.kind === 'sum') return a.neg ? a.terms!.map(flipSign) : a.terms!;
  return [(a.neg ? '-' : '+') + a.key];
}
function prodParts(a: Node): { num: string[]; den: string[] } {
  if (a.kind === 'prod') return { num: a.num!, den: a.den! };
  return { num: [a.key], den: [] };
}

const fs = (f: Frac) => (f.d === 1 && f.n >= 0 ? `${f.n}` : `(${fracToString(f)})`);
const wrap = (n: Node, minPrec: number) => (n.prec < minPrec ? `(${n.expr})` : n.expr);

function combine(a: Node, b: Node, op: '+' | '-' | '*' | '/'): Node | null {
  let v: Frac | null;
  if (op === '+') v = add(a.v, b.v);
  else if (op === '-') v = sub(a.v, b.v);
  else if (op === '*') v = mul(a.v, b.v);
  else v = div(a.v, b.v);
  if (!v) return null;
  const ff = a.ff && b.ff && isInt(v);
  const easy = a.easy && b.easy && isInt(v) && Math.abs(v.n) <= BIG;
  let node: Node;
  if (op === '+' || op === '-') {
    let terms = [...sumTerms(a), ...(op === '+' ? sumTerms(b) : sumTerms(b).map(flipSign))];
    let neg = false;
    if (v.n < 0) {
      terms = terms.map(flipSign);
      neg = true;
    }
    terms.sort();
    if (v.n === 0) {
      const alt = terms.map(flipSign).sort();
      if (alt.join(',') < terms.join(',')) terms = alt;
    }
    const expr = op === '+' ? `${a.expr} + ${b.expr}` : `${a.expr} - ${wrap(b, 2)}`;
    node = { v, kind: 'sum', key: `S[${terms.join(',')}]`, neg, terms, ff, easy, expr, prec: 1, steps: [], firstFrac: null };
  } else {
    const pa = prodParts(a);
    const pb = prodParts(b);
    const num = [...pa.num, ...(op === '*' ? pb.num : pb.den)];
    const den = [...pa.den, ...(op === '*' ? pb.den : pb.num)];
    // ÷1 은 ×1 과 같은 것으로 본다
    for (let k = den.length - 1; k >= 0; k--) if (den[k] === '1') num.push(...den.splice(k, 1));
    num.sort();
    den.sort();
    const expr = op === '*' ? `${wrap(a, 2)} × ${wrap(b, 2)}` : `${wrap(a, 2)} ÷ ${wrap(b, 3)}`;
    node = { v, kind: 'prod', key: `P[${num.join(',')}/${den.join(',')}]`, neg: a.neg !== b.neg, num, den, ff, easy, expr, prec: 2, steps: [], firstFrac: null };
  }
  const sym = ({ '+': '+', '-': '-', '*': '×', '/': '÷' } as const)[op];
  node.steps = [...a.steps, ...b.steps, `${fs(a.v)} ${sym} ${fs(b.v)} = ${fracToString(v)}`];
  node.top = { op: sym, a: a.v, b: b.v };
  node.firstFrac = a.firstFrac ?? b.firstFrac ?? (isInt(v) ? null : v);
  return node;
}

const divs = (s: string) => s.split('÷').length;
const better = (x: Node, y: Node) =>
  x.easy !== y.easy ? x.easy : x.ff !== y.ff ? x.ff : divs(x.expr) !== divs(y.expr) ? divs(x.expr) < divs(y.expr) : x.expr.length !== y.expr.length ? x.expr.length < y.expr.length : x.expr < y.expr;

function merge(map: Map<string, Node>, n: Node) {
  const k = `${n.v.n}/${n.v.d}|${n.neg ? '-' : '+'}${n.key}`;
  const cur = map.get(k);
  if (!cur) {
    map.set(k, n);
    return;
  }
  const best = better(n, cur) ? n : cur;
  map.set(k, { ...best, ff: cur.ff || n.ff, easy: cur.easy || n.easy });
}

/** 부분집합(비트마스크)별 모든 식. full 마스크는 filter 로 걸러 메모리를 아낀다 */
function enumerate(nums: number[], keepFull: (v: Frac) => boolean): Node[] {
  const n = nums.length;
  const full = (1 << n) - 1;
  const memo: Node[][] = Array.from({ length: full + 1 }, () => []);
  for (let i = 0; i < n; i++) memo[1 << i] = [leaf(nums[i])];
  const masks = Array.from({ length: full }, (_, i) => i + 1).sort((a, b) => popcount(a) - popcount(b));
  for (const m of masks) {
    if (popcount(m) < 2) continue;
    const map = new Map<string, Node>();
    const isFull = m === full;
    for (let a = (m - 1) & m; a > 0; a = (a - 1) & m) {
      const b = m ^ a;
      for (const x of memo[a]) {
        for (const y of memo[b]) {
          const ops: ('+' | '-' | '*' | '/')[] = a < b ? ['+', '-', '*', '/'] : ['-', '/'];
          for (const op of ops) {
            if (isFull) {
              // 값부터 보고 필요한 것만 만든다
              const v = op === '+' ? add(x.v, y.v) : op === '-' ? sub(x.v, y.v) : op === '*' ? mul(x.v, y.v) : div(x.v, y.v);
              if (!v || !keepFull(v)) continue;
            }
            const r = combine(x, y, op);
            if (r) merge(map, r);
          }
        }
      }
    }
    memo[m] = [...map.values()];
  }
  return memo[full];
}

function popcount(x: number) {
  let c = 0;
  for (; x; x &= x - 1) c++;
  return c;
}

export interface Solution {
  expr: string;
  key: string;
  /** 정수만 거치는 표현이 있음 */
  intOnly: boolean;
  /** 정수만 + 중간값 ≤ 100 인 표현이 있음 */
  easy: boolean;
  steps: string[];
  top: { op: '+' | '-' | '×' | '÷'; a: Frac; b: Frac };
  firstFrac: Frac | null;
}

/** 목표 값을 만드는 서로 다른(정규화 기준) 해 전부 */
export function solve(nums: number[], target: number): Solution[] {
  const t = frac(target);
  const nodes = enumerate(nums, (v) => eq(v, t)).filter((x) => eq(x.v, t));
  // 같은 정규형(부호 포함)은 하나로
  const byKey = new Map<string, Node>();
  for (const x of nodes) merge(byKey, x);
  const sols = [...byKey.values()].map((x): Solution => ({ expr: x.expr, key: (x.neg ? '-' : '+') + x.key, intOnly: x.ff, easy: x.easy, steps: x.steps, top: x.top!, firstFrac: x.firstFrac }));
  return sols.sort(
    (a, b) =>
      Number(b.easy) - Number(a.easy) ||
      Number(b.intOnly) - Number(a.intOnly) ||
      divs(a.expr) - divs(b.expr) ||
      a.expr.length - b.expr.length ||
      (a.expr < b.expr ? -1 : a.expr > b.expr ? 1 : 0),
  );
}

export interface TargetStat {
  target: number;
  count: number;
  anyInt: boolean;
  anyEasy: boolean;
}

/** (생성기용) 이 수들로 만들 수 있는 [lo, hi] 범위의 정수 목표값별 해 개수 */
export function targetStats(nums: number[], lo: number, hi: number): TargetStat[] {
  const nodes = enumerate(nums, (v) => v.d === 1 && v.n >= lo && v.n <= hi);
  const m = new Map<number, { keys: Set<string>; anyInt: boolean; anyEasy: boolean }>();
  for (const x of nodes) {
    if (x.v.d !== 1 || x.v.n < lo || x.v.n > hi) continue;
    const e = m.get(x.v.n) ?? { keys: new Set<string>(), anyInt: false, anyEasy: false };
    e.keys.add((x.neg ? '-' : '+') + x.key);
    e.anyInt ||= x.ff;
    e.anyEasy ||= x.easy;
    m.set(x.v.n, e);
  }
  return [...m.entries()].map(([target, e]) => ({ target, count: e.keys.size, anyInt: e.anyInt, anyEasy: e.anyEasy })).sort((a, b) => a.target - b.target);
}

/** 대표 식의 마지막 연산 모양 (힌트 1단계용) */
export function lastOp(expr: string): '+' | '-' | '×' | '÷' | null {
  let depth = 0;
  let last: '+' | '-' | '×' | '÷' | null = null;
  let lastPrec = 9;
  for (const c of expr) {
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (depth === 0 && (c === '+' || c === '-' || c === '×' || c === '÷')) {
      const p = c === '+' || c === '-' ? 1 : 2;
      if (p <= lastPrec) {
        last = c;
        lastPrec = p;
      }
    }
  }
  return last;
}
