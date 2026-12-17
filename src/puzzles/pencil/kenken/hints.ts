/**
 * 켄켄 3단계 힌트: 플레이어 판(값 + 메모)에서 사람 기법 솔버의 다음 한 수를 찾아 한국어로 설명한다.
 * 틀린 숫자·정답이 빠진 메모가 있으면 그것부터 알려 준다.
 */
import { josa, josaD } from '../../../core/korean';
import type { Hint, HintMark, HintProvider, PuzzleRecord } from '../../../core/types';
import {
  basicCandidates, bit, cageLabel, cellList, cellName, type Ctx, digitList, digitsOf, makeCtx, nextStep,
  type SState, type Step, TECH_BY_ID,
} from './logic';
import type { KenkenMove, KenkenPuzzle, KenkenSolution, KenkenState } from './types';

type Rec = PuzzleRecord<KenkenPuzzle, KenkenSolution>;

/** 플레이어 판 → 솔버 상태 (메모가 있는 칸은 메모를 후보로 존중) */
export function stateFromPlayer(ctx: Ctx, st: KenkenState): SState {
  const cand = basicCandidates(ctx, st.values);
  for (let c = 0; c < ctx.N; c++) if (!st.values[c] && st.notes[c]) cand[c] &= st.notes[c];
  return { values: st.values.slice(), cand };
}

const cageObj = (ctx: Ctx, k: number) => `‘${cageLabel(ctx.p.cages[k])}’ 케이지`;
const comboText = (cs: number[][]) => cs.map((c) => c.join('·')).join(', ');

/** 칸별로 남는 후보를 말한다: "2행 1열은 1·2만" */
function byCellText(ctx: Ctx, st: SState, elim: { cell: number; digit: number }[]): string {
  const cells = [...new Set(elim.map((e) => e.cell))];
  const parts = cells.map((c) => {
    let m = st.cand[c];
    for (const e of elim) if (e.cell === c) m &= ~bit(e.digit);
    const left = digitsOf(m);
    return left.length === 1
      ? `${josa(cellName(ctx.n, c), '은', '는')} ${left[0]}만`
      : `${josa(cellName(ctx.n, c), '은', '는')} ${digitList(left)}만`;
  });
  return `${parts.join(', ')} 남아요.`;
}

/** 숫자별로 지워지는 칸을 말한다 */
function byDigitText(ctx: Ctx, elim: { cell: number; digit: number }[]): string {
  // 칸별로 묶는다: "3행 2열에서 2·4, 3행 5열에서 2를 지웁니다."
  const m = new Map<number, number[]>();
  for (const e of elim) m.set(e.cell, [...(m.get(e.cell) ?? []), e.digit]);
  const parts = [...m].map(([c, ds]) => `${cellName(ctx.n, c)}에서 ${ds.sort((a, b) => a - b).join('·')}`);
  return `${josa(parts.join(', '), '을', '를')} 지웁니다.`;
}

function placeText(ctx: Ctx, s: Step): string {
  const p = s.place!;
  return `그래서 ${cellName(ctx.n, p.cell)}에 ${josaD(p.digit, '이', '가')} 들어갑니다.`;
}

function cageLastWhy(ctx: Ctx, st: SState, s: Step): string {
  const cg = ctx.p.cages[s.cage!];
  const d = s.place!.digit;
  const others = cg.cells.filter((c) => c !== s.place!.cell).map((c) => st.values[c]);
  const T = cg.target, o = others[0];
  const sum = others.reduce((a, b) => a + b, 0), prod = others.reduce((a, b) => a * b, 1);
  switch (cg.op) {
    case '+': return others.length === 1
      ? `합이 ${josaD(T, '이어야', '여야')} 하는데 다른 칸이 ${josaD(sum, '이에요', '예요')}. 남은 칸은 ${T} − ${sum} = ${d}.`
      : `합이 ${josaD(T, '이어야', '여야')} 하는데 이미 들어간 ${others.join(' + ')}의 합이 ${josaD(sum, '이에요', '예요')}. 남은 칸은 ${T} − ${sum} = ${d}.`;
    case '*': return others.length === 1
      ? `곱이 ${josaD(T, '이어야', '여야')} 하는데 다른 칸이 ${josaD(prod, '이에요', '예요')}. 남은 칸은 ${T} ÷ ${prod} = ${d}.`
      : `곱이 ${josaD(T, '이어야', '여야')} 하는데 이미 들어간 ${others.join(' × ')}의 곱이 ${josaD(prod, '이에요', '예요')}. 남은 칸은 ${T} ÷ ${prod} = ${d}.`;
    case '-': return `두 수의 차가 ${josaD(T, '이어야', '여야')} 하는데 다른 칸이 ${josaD(o, '이에요', '예요')}. ${o} + ${josaD(T, '과', '와')} ${o} − ${T} 중 1~${ctx.n} 안에 드는 수는 ${d}뿐이에요.`;
    case '/': return `큰 수가 작은 수의 ${T}배여야 하는데 다른 칸이 ${josaD(o, '이에요', '예요')}. ${o} × ${josaD(T, '과', '와')} ${o} ÷ ${T} 중 1~${ctx.n} 안에 드는 정수는 ${d}뿐이에요.`;
    default: return '';
  }
}

function lineSumText(ctx: Ctx, s: Step): string {
  const info = s.sum!;
  const cages = info.cages.map((c) => `‘${cageLabel(ctx.p.cages[c.k])}’(${c.sum})`).join(', ');
  const tgt = info.targets.map((c) => cellName(ctx.n, c));
  const rows = info.band.includes('~') ? '이 줄들' : '이 줄';
  const result = s.place
    ? `${josa(tgt[0], '은', '는')} ${info.value}입니다.`
    : `${tgt.join('과 ')}의 합은 ${josaD(info.value, '이에요', '예요')}. ${byDigitText(ctx, s.elim!)}`;
  const total = `${info.band}의 숫자 합은 ${josaD(info.total, '이에요', '예요')}.`;
  if (info.mode === 'innie') {
    const known = info.cages.reduce((a, c) => a + c.sum, 0);
    const sub = info.placedSum ? `합 ${josa(String(known), '과', '와')} 이미 들어간 숫자 합 ${info.placedSum}` : `합 ${known}`;
    return `${total} ${rows} 안에 완전히 들어 있는 케이지 ${cages}의 ${josa(sub, '을', '를')} 빼면 ${josaD(info.value, '이', '가')} 남아요. 그래서 ${result}`;
  }
  const cageSum = info.cages.reduce((a, c) => a + c.sum, 0);
  const sub = info.placedSum ? `줄 합 ${josa(String(info.total), '과', '와')} 이미 들어간 숫자 합 ${info.placedSum}` : `줄 합 ${info.total}`;
  return `${total} ${info.band}의 빈칸을 모두 덮는 케이지 ${cages}의 합은 ${cageSum}인데, 여기서 ${josa(sub, '을', '를')} 빼면 ${info.band} 밖으로 삐져나온 칸의 값이 남아요. 그래서 ${result}`;
}

export function describeStep(ctx: Ctx, st: SState, s: Step): Hint<KenkenMove> {
  const n = ctx.n;
  const name = TECH_BY_ID[s.tech].name;
  const apply: KenkenMove = s.place ? { t: 'set', cell: s.place.cell, d: s.place.digit } : { t: 'eliminate', items: s.elim ?? [] };
  const mark3: HintMark = {
    units: s.units, pattern: s.pattern,
    eliminate: s.elim, place: s.place ? [{ cell: s.place.cell, value: s.place.digit }] : undefined,
  };
  const d = s.digits?.[0] ?? 0;
  const u = s.units[0] ?? '';
  let l1 = '', l2 = '', l3 = '';
  let mark1: HintMark = { units: s.units, cells: s.pattern };
  switch (s.tech) {
    case 'kenken-full-house':
      l1 = `${josa(u, '을', '를')} 보세요.`;
      mark1 = { units: s.units };
      l2 = `${u}에 빈칸이 하나만 남았어요 — 마지막 칸.`;
      l3 = `${u}에 아직 없는 숫자는 ${d}뿐이에요. ${placeText(ctx, s)}`;
      break;
    case 'kenken-cage-last':
      l1 = `${josa(cageObj(ctx, s.cage!), '을', '를')} 보세요.`;
      l2 = `케이지에 빈칸이 하나만 남아 계산으로 바로 정해져요 — 케이지 마지막 칸.`;
      l3 = `${cageLastWhy(ctx, st, s)} ${placeText(ctx, s)}`;
      break;
    case 'kenken-naked-single':
      l1 = `${josa(cellName(n, s.pattern[0]), '을', '를')} 보세요.`;
      mark1 = { cells: s.pattern };
      l2 = '이 칸에 들어갈 수 있는 숫자가 하나뿐이에요 — 후보 하나.';
      l3 = `같은 행·열에 이미 있는 숫자와 케이지 조건을 빼면 남는 후보는 ${d}뿐이에요. ${placeText(ctx, s)}`;
      break;
    case 'kenken-hidden-single':
      l1 = `${josa(u, '을', '를')} 보세요.`;
      mark1 = { units: s.units };
      l2 = `${u}에서 숫자 ${josaD(d, '이', '가')} 들어갈 수 있는 칸이 하나뿐이에요 — 숨은 싱글.`;
      l3 = `${u}의 다른 빈칸은 같은 열·행의 숫자나 케이지 조건 때문에 ${josaD(d, '이', '가')} 될 수 없어요. ${placeText(ctx, s)}`;
      break;
    case 'kenken-cage-combo': {
      const cg = ctx.p.cages[s.cage!];
      l1 = `${josa(cageObj(ctx, s.cage!), '을', '를')} 보세요.`;
      l2 = '케이지 계산만으로 들어갈 수 있는 숫자가 정해져요 — 케이지 조합.';
      const combos = s.combos ?? [];
      const list = combos.length <= 5
        ? `${n}×${n} 판의 숫자로 만들 수 있는 조합은 ${comboText(combos)}${combos.length === 1 ? '뿐이에요' : '예요'}. `
        : `${n}×${n} 판의 숫자로 만들 수 있는 조합을 따져 보세요. `;
      const line = cg.cells.length > 1 ? '(같은 행·열에 놓인 케이지 칸끼리는 같은 숫자가 될 수 없어요.) ' : '';
      l3 = `${josa(cageObj(ctx, s.cage!), '은', '는')} ${cg.cells.length}칸이에요. ${list}${line}그래서 ${byCellText(ctx, st, s.elim!)}`;
      break;
    }
    case 'kenken-cage-cross': {
      l1 = `${josa(cageObj(ctx, s.cage!), '을', '를')} 보세요.`;
      l2 = '케이지의 조합 목록을 행·열에 이미 있는 숫자와 맞춰 보세요 — 케이지 조합 교차.';
      const all = s.combos ?? [], kept = s.kept ?? [];
      const gone = all.filter((c) => !kept.some((k) => k.join() === c.join()));
      const why = gone.length && kept.length <= 5 && gone.length <= 5
        ? `${josa(`조합 ${comboText(gone)}`, '은', '는')} 칸 후보(같은 행·열에 이미 있는 숫자)와 맞지 않아 빠지고 ${comboText(kept)}만 남아요. `
        : '조합마다 케이지 칸의 행·열 후보에 맞게 숫자를 놓아 보면 실제로 가능한 배치가 줄어들어요. ';
      l3 = `${why}그래서 ${byCellText(ctx, st, s.elim!)}`;
      break;
    }
    case 'kenken-cage-line': {
      l1 = `${josa(cageObj(ctx, s.cage!), '과', '와')} ${josa(u, '을', '를')} 함께 보세요.`;
      l2 = `케이지가 어떤 조합이든 숫자 ${josaD(d, '이', '가')} ${u} 쪽 케이지 칸에 들어가요 — 케이지 필수 숫자.`;
      l3 = `${cageObj(ctx, s.cage!)}의 가능한 배치(${comboText(s.kept ?? [])})에서는 언제나 ${josaD(d, '이', '가')} ${u}에 놓인 케이지 칸(${cellList(n, s.pattern)}) 중 하나에 들어가요. 그래서 ${u}의 다른 칸에는 ${josaD(d, '이', '가')} 올 수 없어요. ${byDigitText(ctx, s.elim!)}`;
      break;
    }
    case 'kenken-naked-pair':
    case 'kenken-naked-triple':
      l1 = `${josa(u, '을', '를')} 보세요.`;
      mark1 = { units: s.units };
      l2 = `${u}에 ${josa(name, '이', '가')} 있어요.`;
      l3 = `${cellList(n, s.pattern)}에는 ${digitList(s.digits ?? [])}만 들어갈 수 있어서 이 ${s.pattern.length}칸이 그 숫자들을 나눠 가져요. 그래서 ${u}의 다른 칸에서는 그 숫자들을 지울 수 있어요. ${byDigitText(ctx, s.elim!)}`;
      break;
    case 'kenken-line-sum':
      l1 = `${josa(u, '을', '를')} 보세요.`;
      mark1 = { units: s.units };
      l2 = `한 행·열에는 1~${n}이 한 번씩 들어가서 합이 항상 ${(n * (n + 1)) / 2}이에요 — 행·열 합 규칙.`;
      l3 = lineSumText(ctx, s);
      break;
    case 'kenken-assume': {
      const a = s.assume!;
      const c = cellName(n, a.cell);
      l1 = `${josa(c, '을', '를')} 보세요. 후보가 ${josa(digitList(s.digits ?? []), '이에요', '예요')}.`;
      mark1 = { cells: [a.cell] };
      l2 = '후보 하나를 넣었다고 가정하고 따라가 보면 모순이 생겨요 — 가정·모순.';
      l3 = `${c}에 ${josaD(a.digit, '을', '를')} 넣어 보세요. 이어지는 칸을 차례로 채워 가면 ${a.reason}. 그래서 ${josa(c, '은', '는')} ${josaD(a.digit, '이', '가')} 아니에요 — 후보에서 지웁니다.`;
      break;
    }
  }
  return {
    kind: 'deduction',
    level1: { text: l1, mark: mark1 },
    level2: { text: l2, techniqueId: s.tech, mark: { ...mark1, pattern: s.pattern } },
    level3: { text: l3, mark: mark3, apply },
  };
}

export function mistakeHint(rec: Rec, st: KenkenState): Hint<KenkenMove> | null {
  const ctx = makeCtx(rec.puzzle);
  const sol = rec.solution;
  const n = ctx.n;
  const wrong = st.values.findIndex((v, i) => v && v !== Number(sol[i]));
  if (wrong >= 0) {
    const row = `${Math.floor(wrong / n) + 1}행`;
    return {
      kind: 'mistake',
      level1: { text: `판에 틀린 숫자가 있어요. ${josa(row, '을', '를')} 확인해 보세요.`, mark: { units: [row] } },
      level2: { text: `${cellName(n, wrong)}의 숫자가 정답과 달라요.`, mark: { cells: [wrong] } },
      level3: { text: `${cellName(n, wrong)}의 ${josaD(st.values[wrong], '을', '를')} 지우세요.`, mark: { cells: [wrong] }, apply: { t: 'set', cell: wrong, d: 0 } },
    };
  }
  const bad = st.notes.findIndex((m, i) => !st.values[i] && m && !(m & bit(Number(sol[i]))));
  if (bad >= 0) {
    const row = `${Math.floor(bad / n) + 1}행`;
    const basic = basicCandidates(ctx, st.values)[bad];
    return {
      kind: 'mistake',
      level1: { text: `메모 중에 정답 후보가 빠진 칸이 있어요. ${josa(row, '을', '를')} 확인해 보세요.`, mark: { units: [row] } },
      level2: { text: `${cellName(n, bad)}의 메모에서 들어가야 할 후보가 지워졌어요.`, mark: { cells: [bad] } },
      level3: { text: `${cellName(n, bad)}의 메모를 다시 채웁니다.`, mark: { cells: [bad] }, apply: { t: 'setNotes', cell: bad, mask: basic } },
    };
  }
  return null;
}

export const kenkenHints: HintProvider<KenkenPuzzle, KenkenSolution, KenkenState, KenkenMove> = {
  next(rec, st) {
    const m = mistakeHint(rec, st);
    if (m) return m;
    if (st.values.every((v) => v > 0)) return null;
    const ctx = makeCtx(rec.puzzle);
    const s = stateFromPlayer(ctx, st);
    const step = nextStep(ctx, s);
    if (step) return describeStep(ctx, s, step);
    // 안전망: 기법으로 이어지지 않으면 정답에서 한 칸을 알려 준다
    const c = st.values.findIndex((v) => !v);
    const d = Number(rec.solution[c]);
    return {
      kind: 'deduction',
      level1: { text: `${josa(cellName(ctx.n, c), '을', '를')} 보세요.`, mark: { cells: [c] } },
      level2: { text: '지금 메모 상태에서는 기법으로 바로 이어지는 수를 찾지 못했어요.', mark: { cells: [c] } },
      level3: { text: `${cellName(ctx.n, c)}에는 ${josaD(d, '이', '가')} 들어갑니다.`, mark: { cells: [c], place: [{ cell: c, value: d }] }, apply: { t: 'set', cell: c, d } },
    };
  },
};
