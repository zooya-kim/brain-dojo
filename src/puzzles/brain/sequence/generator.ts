/**
 * 수열·규칙 문제 생성 (Node 전용). 의도한 규칙으로 수열을 만든 뒤 analyze 로
 * "맞는 규칙이 모두 같은 답"·등급을 확인한다. 힌트·해설은 의도한 규칙으로 쓴다.
 *  R1: 단일 규칙 수열 / R2: 규칙 2개 교차 / R3: 규칙 2개 겹침 수열 + 행렬(속성 2개) 반반
 *  R4: 행렬(속성 3개 이상) 2/3 + 글자 규칙 1/3
 */
import { josa, josaRo } from '../../../core/korean';
import type { Rng } from '../../../core/rng';
import type { Made, Maker, PuzzleRecord, Round } from '../../../core/types';
import { alphabetOf, analyze } from './analyze';
import { diffs } from './families';
import { analyzeMatrix, type Attr, ATTR_KO, ATTRS, describeCell, RANGE, ruleKo } from './matrix';
import type { Cell, SeqPuzzle } from './types';

const ida = (s: string | number) => josa(String(s), '이에요', '예요');
const sg = (v: number) => (v >= 0 ? `+${v}` : `−${-v}`);
const num = (v: number) => (v < 0 ? `(−${-v})` : String(v));

interface Intended {
  seq: number[];
  fam: string;
  l1: string;
  l2: string;
  /** 규칙 설명 한 문장 */
  rule: string;
  /** 1단계에서 강조할 칸 (없으면 전체) */
  mark?: (blank: number) => number[];
}

const rint = (rng: Rng, a: number, b: number) => a + rng.int(b - a + 1);

const DIFF_L1 = '이웃한 두 수의 차를 차례로 적어 보세요.';

function genNum(fam: string, rng: Rng, L: number): Intended | null {
  const build = (a0: number[], step: (s: number[], i: number) => number) => {
    const s = [...a0];
    while (s.length < L) s.push(step(s, s.length));
    return s;
  };
  switch (fam) {
    case 'quad': {
      const a0 = rint(rng, 1, 20);
      const d0 = rint(rng, -3, 6);
      const e = rng.pick([1, 2, 3, 4, -2]);
      let d = d0;
      const seq = build([a0], (s) => {
        const v = s[s.length - 1] + d;
        d += e;
        return v;
      });
      return { seq, fam, l1: DIFF_L1, l2: '차가 다시 일정하게 변해요. 차의 차를 보세요.', rule: `차가 ${josaRo(diffs(seq).join(', '))} ${Math.abs(e)}씩 ${e > 0 ? '커져요' : '작아져요'}.` };
    }
    case 'alt2': {
      const a0 = rint(rng, 1, 20);
      const d1 = rint(rng, 2, 9);
      const d2 = rng.pick([-1, -2, -3, -4, -5, 1, 2]);
      if (d1 === d2 || d1 + d2 === 0) return null;
      const seq = build([a0], (s, i) => s[i - 1] + (i % 2 === 1 ? d1 : d2));
      return { seq, fam, l1: DIFF_L1, l2: '더하는(빼는) 수가 두 가지로 번갈아 나와요.', rule: `${sg(d1)}, ${sg(d2)}가 번갈아 나와요.` };
    }
    case 'fib': {
      const a = rint(rng, 1, 6);
      const b = rint(rng, 1, 9);
      const seq = build([a, b], (s, i) => s[i - 1] + s[i - 2]);
      return { seq, fam, l1: '어떤 수를 그 바로 앞의 두 수와 비교해 보세요.', l2: '앞의 두 수로 다음 수를 만들어요.', rule: `앞의 두 수를 더하면 다음 수예요 (${seq[2]} + ${seq[3]} = ${seq[4]}).` };
    }
    case 'geo': {
      const r = rng.pick([2, 3, -2, 2]);
      const a0 = rint(rng, 1, 5);
      const seq = build([a0], (s, i) => s[i - 1] * r);
      if (rng.int(3) === 0 && r === 2) seq.reverse(); // 반씩 줄어드는 수열
      const ratio = seq[1] / seq[0];
      return {
        seq,
        fam,
        l1: '이웃한 두 수가 몇 배인지 보세요.',
        l2: '매번 같은 수를 곱해요(나눠요).',
        rule: ratio === 0.5 ? '매번 반으로 줄어요(÷2).' : `매번 ${num(ratio)}${josa(String(ratio), '을', '를').slice(String(ratio).length)} 곱해요.`,
      };
    }
    case 'cube': {
      const b = rint(rng, 1, 3);
      const c = rint(rng, -6, 6);
      const seq = build([], (_s, i) => (b + i) ** 3 + c);
      const cs = c === 0 ? '' : c > 0 ? ` + ${c}` : ` − ${-c}`;
      return {
        seq,
        fam,
        l1: '각 수를 1, 8, 27, 64, 125, 216, 343 …과 비교해 보세요.',
        l2: '세제곱수(n × n × n)에 일정한 수를 더하거나 뺀 수열이에요.',
        rule: `${b}³${cs}, ${b + 1}³${cs}, ${b + 2}³${cs} …처럼 세제곱수${c === 0 ? '를 차례로 늘어놓았어요' : ida(cs)}.`,
      };
    }
    case 'muladd': {
      const k = rng.pick([2, 3, 2]);
      const c = rng.pick([-3, -2, -1, 1, 2, 3, 4, 5]);
      const a0 = rint(rng, 1, 6);
      const seq = build([a0], (s, i) => s[i - 1] * k + c);
      return { seq, fam, l1: `앞 수의 ${k}배와 다음 수를 비교해 보세요.`, l2: '곱한 다음 일정한 수를 더하거나 빼요.', rule: `앞 수 × ${k} ${c > 0 ? '+' : '−'} ${Math.abs(c)} = 다음 수예요.` };
    }
    case 'inter': {
      const sub = (kind: number, start: number, p: number) => (i: number) => (kind === 0 ? start + p * i : kind === 1 ? start * p ** i : start);
      const ka = rng.pick([0, 0, 1]);
      const kb = rng.pick([0, 1, 2]);
      const pa = ka === 0 ? rng.pick([2, 3, 4, 5, -2, -3]) : 2;
      const pb = kb === 0 ? rng.pick([3, 4, 6, 7, -1, -4]) : kb === 1 ? rng.pick([2, 3]) : 0;
      const fa = sub(ka, ka === 1 ? rint(rng, 1, 3) : rint(rng, 1, 30), pa);
      const fb = sub(kb, kb === 1 ? rint(rng, 1, 3) : rint(rng, 1, 30), pb);
      const seq = build([], (_s, i) => (i % 2 === 0 ? fa(i / 2) : fb((i - 1) / 2)));
      const d = (kind: number, p: number, s0: number, last: boolean) =>
        kind === 0 ? `${sg(p)}씩 ${last ? '변해요' : '변하고'}` : kind === 1 ? `×${p}씩 ${last ? '변해요' : '변하고'}` : last ? `늘 ${ida(s0)}` : `늘 ${josa(String(s0), '이고', '고')}`;
      return {
        seq,
        fam,
        l1: '홀수 번째 수와 짝수 번째 수를 따로 떼어 보세요.',
        l2: '두 수열이 한 칸씩 번갈아 끼어 있어요.',
        rule: `홀수 번째는 ${d(ka, pa, seq[0], false)}, 짝수 번째는 ${d(kb, pb, seq[1], true)}.`,
        mark: (blank) => seq.map((_, i) => i).filter((i) => i % 2 === blank % 2 && i !== blank),
      };
    }
    case 'altops': {
      const k = rng.pick([2, 3]);
      const c = rng.pick([1, 2, 3, 4, 5, -1, -2, -3]);
      const phase = rng.int(2);
      const a0 = rint(rng, 1, 9);
      const seq = build([a0], (s, i) => ((i - 1) % 2 === phase ? s[i - 1] * k : s[i - 1] + c));
      const first = phase === 0 ? `×${k}` : sg(c);
      const second = phase === 0 ? sg(c) : `×${k}`;
      return {
        seq,
        fam,
        l1: '이웃한 두 수 사이에 어떤 계산을 했는지 하나씩 적어 보세요.',
        l2: '곱하기와 더하기(빼기)가 번갈아 나와요.',
        rule: `${first}, ${josa(second, '이', '가')} 번갈아 나와요.`,
      };
    }
    case 'digsum': {
      const a0 = rint(rng, 10, 60);
      const ds = (v: number) => String(v).split('').map(Number);
      const seq = build([a0], (s, i) => s[i - 1] + ds(s[i - 1]).reduce((x, y) => x + y, 0));
      const x = seq[2];
      return {
        seq,
        fam,
        l1: '이웃한 두 수의 차를 앞 수의 각 자리 숫자와 비교해 보세요.',
        l2: '앞 수의 각 자리 숫자를 모두 더한 만큼 커져요.',
        rule: `예: ${x} + (${ds(x).join(' + ')}) = ${seq[3]}.`,
      };
    }
    case 'diffgeo': {
      const a0 = rint(rng, 1, 20);
      const d0 = rint(rng, 1, 4) * rng.pick([1, 1, -1]);
      const r = rng.pick([2, 3, 2]);
      let d = d0;
      const seq = build([a0], (s) => {
        const v = s[s.length - 1] + d;
        d *= r;
        return v;
      });
      return { seq, fam, l1: DIFF_L1, l2: '차가 매번 같은 배수로 커져요.', rule: `차가 ${josaRo(diffs(seq).join(', '))} 매번 ${r}배가 돼요.` };
    }
    case 'cubic': {
      const p = rng.pick([1, 1, 2]);
      const q = rint(rng, -3, 3);
      const r = rint(rng, -4, 4);
      const s0 = rint(rng, 0, 10);
      if (q === 0 && r === 0) return null;
      const seq = build([], (_s, i) => p * (i + 1) ** 3 + q * (i + 1) ** 2 + r * (i + 1) + s0);
      const d = diffs(seq);
      const dd = diffs(d);
      return {
        seq,
        fam,
        l1: '차를 구하고, 그 차들의 차를 한 번 더 구해 보세요.',
        l2: '차를 세 번 구하면 일정해져요.',
        rule: `차: ${d.join(', ')} → 차의 차: ${dd.join(', ')} → 그다음 차는 늘 ${ida(6 * p)}.`,
      };
    }
    case 'fibc': {
      const a = rint(rng, 1, 6);
      const b = rint(rng, 1, 8);
      const c = rng.pick([-2, -1, 1, 2, 3]);
      const seq = build([a, b], (s, i) => s[i - 1] + s[i - 2] + c);
      return {
        seq,
        fam,
        l1: '앞의 두 수를 더해 다음 수와 비교해 보세요.',
        l2: '앞의 두 수를 더한 뒤 일정한 수를 더하거나 빼요.',
        rule: `앞의 두 수의 합 ${c > 0 ? '+' : '−'} ${Math.abs(c)} = 다음 수예요 (${seq[2]} + ${seq[3]} ${c > 0 ? '+' : '−'} ${Math.abs(c)} = ${seq[4]}).`,
      };
    }
    case 'trib': {
      const a = rint(rng, 0, 2);
      const b = rint(rng, 1, 3);
      const c = rint(rng, 1, 4);
      const seq = build([a, b, c], (s, i) => s[i - 1] + s[i - 2] + s[i - 3]);
      return {
        seq,
        fam,
        l1: '어떤 수를 그 앞의 몇 수와 비교해 보세요.',
        l2: '앞의 두 수만으로는 안 맞아요. 더 앞까지 보세요.',
        rule: `앞의 세 수를 더하면 다음 수예요 (${seq[2]} + ${seq[3]} + ${seq[4]} = ${seq[5]}).`,
      };
    }
    case 'muladdn': {
      const k = 2;
      const e0 = rint(rng, 0, 3);
      const de = rng.pick([1, 1, 2, -1]);
      const a0 = rint(rng, 1, 5);
      let e = e0;
      const seq = build([a0], (s) => {
        const v = s[s.length - 1] * k + e;
        e += de;
        return v;
      });
      const es = seq.slice(1, 5).map((v, i) => v - k * seq[i]);
      return {
        seq,
        fam,
        l1: `앞 수의 ${k}배와 다음 수를 비교해 보세요.`,
        l2: `×${k} 한 뒤 더하는 수가 일정하게 변해요.`,
        rule: `앞 수 × ${k}에 ${es.map(sg).join(', ')} …을 차례로 더해요.`,
      };
    }
  }
  return null;
}

const FAMS_BY_ROUND: Record<1 | 2 | 3, string[]> = {
  1: ['quad', 'alt2', 'fib', 'geo', 'cube'],
  2: ['muladd', 'inter', 'altops', 'digsum'],
  // 차가 등비인 수열(diffgeo)은 a(n) = k·a(n−1) + c 와 같아서 2단계로 판정되므로 3단계 생성에서는 뺀다
  3: ['cubic', 'fibc', 'trib', 'muladdn'],
};

function makeNum(round: 1 | 2 | 3, rng: Rng, existing: PuzzleRecord[]): Made | null {
  const fams = FAMS_BY_ROUND[round];
  const used = existing.filter((r) => (r.puzzle as SeqPuzzle).kind === 'num').map((r) => r.meta?.note ?? '');
  const cnt = (f: string) => used.filter((u) => u === f).length;
  const min = Math.min(...fams.map(cnt));
  // 덜 나온 규칙을 우선하되, 한 규칙이 계속 실패해도 멈추지 않도록 가끔은 아무 규칙이나 고른다
  const fam = rng.int(4) ? rng.pick(fams.filter((f) => cnt(f) === min)) : rng.pick(fams);
  const L = round === 1 ? 7 : 8;
  const it = genNum(fam, rng, L);
  if (!it) return null;
  const seq = it.seq;
  if (seq.some((v) => !Number.isSafeInteger(v) || Math.abs(v) > 3000) || new Set(seq).size < 4) return null;
  const maxAbs = Math.max(...seq.map(Math.abs));
  const blank = maxAbs <= 300 && rng.int(round === 1 ? 3 : 4) === 0 ? rint(rng, 2, L - 2) : L - 1;
  const terms: (number | null)[] = seq.map((v, i) => (i === blank ? null : v));
  const ans = seq[blank];
  const where = blank === L - 1 ? '다음 수는' : '빈칸은';
  const mark = it.mark ? it.mark(blank) : seq.map((_, i) => i).filter((i) => i !== blank);
  const p: SeqPuzzle = {
    kind: 'num',
    terms,
    hints: [it.l1, it.l2, `${it.rule} 그래서 ${where} ${ida(ans)}.`],
    mark,
  };
  const a = analyze(p);
  if (a.count !== 1 || a.tier !== round || a.answer !== String(ans)) return null;
  return {
    puzzle: p,
    solution: String(ans),
    grade: { tier: round, hardest: a.hardest, techniqueCounts: {}, score: a.score },
    meta: { source: 'generated', note: fam },
    explanation: `규칙: ${it.rule} 그래서 ${where} ${ida(ans)}.`,
  };
}

// ── 글자 수열 (R4) ─────────────────────────────
function letterTrack(rng: Rng, N: number, L: number): { idx: number[]; rule: string; l2: string } | null {
  const kind = rng.int(3);
  let idx: number[] = [];
  let rule = '';
  let l2 = '';
  if (kind === 0) {
    const d = rng.pick([2, 3, 4, -2, -3, 3]);
    const s = d > 0 ? rint(rng, 1, 4) : rint(rng, N - 3, N);
    idx = Array.from({ length: L }, (_, i) => s + d * i);
    rule = `번호가 ${sg(d)}씩 변해요`;
    l2 = '글자 번호가 일정하게 늘거나 줄어요.';
  } else if (kind === 1) {
    const s = rint(rng, 1, 2);
    const d0 = 1;
    idx = [s];
    for (let i = 1, d = d0; i < L; i++, d++) idx.push(idx[i - 1] + d);
    rule = `번호의 차가 1, 2, 3, …으로 하나씩 커져요`;
    l2 = '글자 번호의 차가 일정하게 커져요.';
  } else {
    const d1 = rng.pick([3, 4, 5]);
    const d2 = rng.pick([-1, -2]);
    const s = rint(rng, 1, 3);
    idx = [s];
    for (let i = 1; i < L; i++) idx.push(idx[i - 1] + (i % 2 === 1 ? d1 : d2));
    rule = `번호가 ${sg(d1)}, ${sg(d2)}씩 번갈아 변해요`;
    l2 = '글자 번호에 더하는 수가 두 가지로 번갈아 나와요.';
  }
  if (idx.some((v) => v < 1 || v > N)) return null;
  return { idx, rule, l2 };
}

function numTrack(rng: Rng, L: number): { vals: number[]; rule: string } {
  const kind = rng.int(3);
  if (kind === 0) {
    const s = rint(rng, 1, 9);
    const d = rint(rng, 2, 7);
    return { vals: Array.from({ length: L }, (_, i) => s + d * i), rule: `수는 ${sg(d)}씩 커져요` };
  }
  if (kind === 1) {
    const s = rint(rng, 1, 3);
    return { vals: Array.from({ length: L }, (_, i) => s * 2 ** i), rule: '수는 2배씩 커져요' };
  }
  const s = rint(rng, 1, 3);
  return { vals: Array.from({ length: L }, (_, i) => (s + i) ** 2), rule: `수는 ${s}², ${s + 1}², ${s + 2}² …처럼 제곱수예요` };
}

function makeSym(rng: Rng): Made | null {
  const alphabet = rng.pick(['ko', 'en', 'ko'] as const);
  const al = alphabetOf(alphabet);
  const L = 6;
  const lt = letterTrack(rng, al.length, L);
  if (!lt) return null;
  const mixed = rng.int(2) === 1;
  const nt = mixed ? numTrack(rng, L) : null;
  const items = lt.idx.map((l, i) => al[l - 1] + (nt ? String(nt.vals[i]) : ''));
  const ans = items[L - 1];
  const p: SeqPuzzle = {
    kind: 'sym',
    alphabet,
    terms: [...items.slice(0, -1), null],
    hints: [
      `${mixed ? '글자와 수를 따로 떼어 보세요. ' : ''}글자를 순서 번호로 바꿔 보세요 (${alphabet === 'ko' ? 'ㄱ=1, ㄴ=2, ㄷ=3 …' : 'A=1, B=2, C=3 …'}).`,
      lt.l2 + (nt ? ` ${nt.rule}.` : ''),
      `글자 번호 ${lt.idx.slice(0, -1).join(', ')} → ${lt.rule}. 다음 번호는 ${lt.idx[L - 1]}, 글자로 ‘${al[lt.idx[L - 1] - 1]}’${nt ? `. ${nt.rule}: 다음 수는 ${nt.vals[L - 1]}` : ''}. 답은 ${ans}.`,
    ],
    mark: [0, 1, 2, 3, 4],
  };
  const a = analyze(p);
  if (a.count !== 1 || a.tier !== 4 || a.answer !== ans.toUpperCase()) return null;
  return {
    puzzle: p,
    solution: ans,
    grade: { tier: 4, hardest: a.hardest, techniqueCounts: {}, score: a.score },
    meta: { source: 'generated', note: 'sym' },
    explanation: `글자를 번호로 바꾸면 ${lt.idx.join(', ')}: ${lt.rule}.${nt ? ` ${nt.rule}.` : ''} 그래서 답은 ${ans}.`,
  };
}

// ── 3×3 행렬 (R3, R4) ─────────────────────────
type Rule = 'const' | 'rowconst' | 'perm' | 'prog';

function makeMatrix(nVary: number, rng: Rng): Made | null {
  const vary = rng.shuffle([...ATTRS]).slice(0, nVary);
  const grid: Cell[] = Array.from({ length: 9 }, () => ({ shape: 0, count: 1, fill: 0, size: 1 }));
  const used: Record<string, Rule> = {};
  for (const a of ATTRS) {
    const [lo, hi] = RANGE[a];
    const vals = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    let rule: Rule = 'const';
    if (vary.includes(a)) {
      const opts: Rule[] = a === 'count' ? ['perm', 'prog', 'rowconst'] : ['perm', 'perm', 'rowconst'];
      rule = rng.pick(opts);
    }
    used[a] = rule;
    if (rule === 'const') {
      const v = a === 'count' ? rint(rng, 1, 3) : rng.pick(vals);
      for (const c of grid) c[a] = v;
    } else if (rule === 'rowconst') {
      const vs = rng.shuffle([...vals]).slice(0, 3);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) grid[r * 3 + c][a] = a === 'count' ? Math.min(vs[r], 4) : vs[r];
      if (a === 'count' && new Set([0, 3, 6].map((i) => grid[i].count)).size < 3) return null;
    } else if (rule === 'perm') {
      const vs = rng.shuffle([...vals]).slice(0, 3);
      const dir = rng.pick([1, 2]);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) grid[r * 3 + c][a] = vs[(c + dir * r) % 3];
    } else {
      const step = rng.pick([1, -1]);
      const starts = rng.shuffle(step > 0 ? [1, 2, 3] : [3, 4, 5]);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) grid[r * 3 + c][a] = starts[r] + step * c;
    }
  }
  // 너무 쉬운 판(줄마다 같은 값만 있는 것) 막기: 줄 안에서 바뀌는 규칙이 R3 은 1개, R4 는 2개 이상
  const moving = vary.filter((a) => used[a] === 'perm' || used[a] === 'prog').length;
  if (moving < (nVary >= 3 ? 2 : 1)) return null;
  const answer = { ...grid[8] };
  const cells: (Cell | null)[] = [...grid.slice(0, 8), null];
  // 보기: 정답 + 속성 1~2개를 바꾼 그럴듯한 오답 6개
  const options: Cell[] = [answer];
  const key = (c: Cell) => ATTRS.map((a) => c[a]).join(',');
  const seen = new Set([key(answer)]);
  let guard = 0;
  while (options.length < 7 && guard++ < 200) {
    const d = { ...answer };
    const k = rng.int(10) < 7 ? 1 : 2;
    const pool = rng.int(4) === 0 ? [...ATTRS] : vary;
    for (const a of rng.shuffle([...pool]).slice(0, k) as Attr[]) {
      const [lo, hi] = RANGE[a];
      // 판에 나온 값을 우선 쓴다
      const seenVals = [...new Set(grid.map((c) => c[a]))].filter((v) => v !== answer[a]);
      const cand = seenVals.length && rng.int(3) ? seenVals : Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((v) => v !== answer[a]);
      d[a] = rng.pick(cand);
    }
    if (seen.has(key(d))) continue;
    seen.add(key(d));
    options.push(d);
  }
  if (options.length < 7) return null;
  rng.shuffle(options);
  const p0 = { cells, options };
  const m = analyzeMatrix(p0.cells, p0.options);
  if (!m.predicted || m.matches.length !== 1) return null;
  const idx = m.matches[0];
  const vNames = m.varying.map((a) => ATTR_KO[a]);
  const rules = m.varying.map((a) => ruleKo(a, m.rules[a]!, cells));
  const p: SeqPuzzle = {
    kind: 'matrix',
    cells,
    options,
    hints: [
      `가로줄마다 ${josa(vNames.join('·'), '을', '를')} 비교해 보세요. 첫째·둘째 줄에서 규칙을 찾아 셋째 줄에 적용해요.`,
      `${rules.join('. ')}.`,
      `셋째 줄에 규칙을 적용하면 빈칸은 ‘${describeCell(m.predicted)}’, ${idx + 1}번 보기예요.`,
    ],
    mark: [0, 1, 2, 3, 4, 5],
  };
  const a = analyze(p);
  if (a.count !== 1 || !a.tier || a.answer !== String(idx)) return null;
  return {
    puzzle: p,
    solution: String(idx),
    grade: { tier: a.tier, hardest: a.hardest, techniqueCounts: {}, score: a.score },
    meta: { source: 'generated', note: `matrix-${m.varying.join('+')}` },
    explanation: `${rules.join('. ')}. 그래서 빈칸은 ‘${describeCell(m.predicted)}’(${idx + 1}번)이에요.`,
  };
}

export const make: Maker = (round: Round, rng, existing) => {
  if (round === 1 || round === 2) return makeNum(round, rng, existing);
  const nMatrix = existing.filter((r) => (r.puzzle as SeqPuzzle).kind === 'matrix').length;
  if (round === 3) {
    // 반은 행렬(속성 2개), 반은 규칙이 겹친 수열
    return nMatrix * 2 < existing.length + 1 ? makeMatrix(2, rng) : makeNum(3, rng, existing);
  }
  // R4: 행렬 2/3, 글자 수열 1/3
  return nMatrix * 3 < (existing.length + 1) * 2 ? makeMatrix(rng.int(4) === 0 ? 4 : 3, rng) : makeSym(rng);
};
