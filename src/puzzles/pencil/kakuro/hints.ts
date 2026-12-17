/**
 * 카쿠로 3단계 힌트: 플레이어 판(값 + 메모)에서 사람 기법 솔버의 다음 한 수를 찾아 한국어로 설명한다.
 * 틀린 숫자·정답이 빠진 메모가 있으면 그것부터 알려 준다.
 */
import { josa, josaD } from '../../../core/korean';
import type { Hint, HintMark, HintProvider, PuzzleRecord } from '../../../core/types';
import {
  basicCandidates, bit, cellList, cellName, comboText, type Ctx, digitsOf, makeCtx, nextStep, placedMask,
  runLabel, type SState, type Step, TECH_BY_ID,
} from './logic';
import type { KakuroMove, KakuroPuzzle, KakuroSolution, KakuroState } from './types';

type Rec = PuzzleRecord<KakuroPuzzle, KakuroSolution>;

export function stateFromPlayer(ctx: Ctx, st: KakuroState): SState {
  const cand = basicCandidates(ctx, st.values);
  for (const c of ctx.whites) if (!st.values[c] && st.notes[c]) cand[c] &= st.notes[c];
  return { values: st.values.slice(), cand };
}

const digitList = (ds: number[]) => ds.join('·');
const comboList = (cs: number[]) => cs.map(comboText).join(', ');

function byDigitText(ctx: Ctx, elim: { cell: number; digit: number }[]): string {
  // 칸별로 묶는다: "3행 2열에서 2·4, 3행 5열에서 2를 지웁니다."
  const m = new Map<number, number[]>();
  for (const e of elim) m.set(e.cell, [...(m.get(e.cell) ?? []), e.digit]);
  const parts = [...m].map(([c, ds]) => `${cellName(ctx, c)}에서 ${ds.sort((a, b) => a - b).join('·')}`);
  return `${josa(parts.join(', '), '을', '를')} 지웁니다.`;
}

/** 줄의 빈칸에 남는 후보 */
function runLeftText(st: SState, s: Step, ctx: Ctx): string {
  const run = ctx.runs[s.run!];
  let U = 0;
  for (const c of run.cells) {
    if (st.values[c]) continue;
    let m = st.cand[c];
    for (const e of s.elim ?? []) if (e.cell === c) m &= ~bit(e.digit);
    U |= m;
  }
  return `이 줄의 빈칸 후보는 ${digitList(digitsOf(U))}${digitsOf(U).length === 1 ? '뿐이에요' : '로 줄어요'}.`;
}

const placeText = (ctx: Ctx, s: Step) => `그래서 ${cellName(ctx, s.place!.cell)}에 ${josaD(s.place!.digit, '이', '가')} 들어갑니다.`;

function regionText(ctx: Ctx, s: Step): string {
  const g = s.region!;
  const main = g.mainDir === 'a' ? '가로줄' : '세로줄';
  const sec = g.mainDir === 'a' ? '세로줄' : '가로줄';
  const tg = g.targets.map((c) => cellName(ctx, c));
  const what = g.targets.length === 1 ? `${josa(tg[0], '은', '는')} ${g.value}입니다.` : `${tg.join('과 ')}의 합은 ${josaD(g.value, '이에요', '예요')}. ${byDigitText(ctx, s.elim!)}`;
  const insideList = g.insideRuns.map((id) => `합 ${ctx.runs[id].sum}`).join(', ');
  const head = `영역의 모든 칸을 더하면 ${main} 합들의 합 ${josaD(g.mainSum, '이에요', '예요')}.`;
  if (g.mode === 'innie') {
    const sub = g.placedSum ? `${insideList}, 모두 ${g.insideSum})과 이미 들어간 숫자 합 ${g.placedSum}` : `${insideList}, 모두 ${g.insideSum})`;
    return `${head} 영역 안에 완전히 들어 있는 ${sec}(${josa(sub, '을', '를')} 빼면 ${sec}에 속하지 않은 칸만 남아요. 그래서 ${what}`;
  }
  const inner = g.mainSum - g.insideSum;
  const insidePart = g.insideRuns.length ? ` 영역 안에 완전히 들어 있는 ${sec} 합 ${josa(String(g.insideSum), '을', '를')} 빼면` : '';
  const sub = g.placedSum ? `${josa(String(inner), '과', '와')} 영역 밖에 이미 들어간 숫자 합 ${g.placedSum}` : String(inner);
  return `${head}${insidePart} 영역 밖으로 이어지는 ${sec}들이 영역 안에서 차지하는 합은 ${josaD(inner, '이에요', '예요')}. 그 ${sec}들의 전체 합 ${g.partialSum}에서 ${josa(sub, '을', '를')} 빼면 영역 밖으로 나간 빈칸만 남아요. 그래서 ${what}`;
}

export function describeStep(ctx: Ctx, st: SState, s: Step): Hint<KakuroMove> {
  const name = TECH_BY_ID[s.tech].name;
  const apply: KakuroMove = s.place ? { t: 'set', cell: s.place.cell, d: s.place.digit } : { t: 'eliminate', items: s.elim ?? [] };
  const mark3: HintMark = {
    units: s.units, pattern: s.pattern,
    eliminate: s.elim, place: s.place ? [{ cell: s.place.cell, value: s.place.digit }] : undefined,
  };
  const run = s.run !== undefined ? ctx.runs[s.run] : undefined;
  const runObj = run ? josa(runLabel(ctx, run), '을', '를') : '';
  const d = s.digits?.[0] ?? 0;
  let l1 = '', l2 = '', l3 = '';
  let mark1: HintMark = { units: s.units };
  switch (s.tech) {
    case 'kakuro-last-cell': {
      const placed = run!.cells.filter((c) => st.values[c]).map((c) => st.values[c]);
      const ps = placed.reduce((a, b) => a + b, 0);
      l1 = `${runObj} 보세요.`;
      l2 = '줄에 빈칸이 하나만 남았어요 — 줄의 마지막 칸.';
      const expr = placed.length > 1 ? `${placed.join(' + ')} = ${ps}` : String(ps);
      l3 = `합 ${run!.sum}에서 이미 들어간 ${josa(expr, '을', '를')} 빼면 ${josaD(d, '이에요', '예요')}. ${placeText(ctx, s)}`;
      break;
    }
    case 'kakuro-naked-single': {
      const c = s.place!.cell;
      const [a, dn] = ctx.runOf[c];
      l1 = `${josa(cellName(ctx, c), '을', '를')} 보세요.`;
      mark1 = { cells: [c] };
      l2 = '가로줄과 세로줄 후보가 겹치는 숫자가 하나뿐이에요 — 칸 교차.';
      l3 = `${josa(runLabel(ctx, ctx.runs[a]), '과', '와')} ${runLabel(ctx, ctx.runs[dn])}에 모두 들어갈 수 있는 후보(이미 들어간 숫자 제외)는 ${d}뿐이에요. ${placeText(ctx, s)}`;
      break;
    }
    case 'kakuro-combo': {
      const cs = s.combos ?? [];
      const len = run!.cells.length;
      const P = placedMask(st, run!);
      l1 = `${runObj} 보세요.`;
      l2 = cs.length === 1
        ? `${len}칸으로 합 ${josa(String(run!.sum), '을', '를')} 만드는 조합이 하나뿐이에요 — 유일 조합.`
        : `${len}칸으로 합 ${josa(String(run!.sum), '을', '를')} 만드는 숫자 조합을 떠올려 보세요 — 조합 후보.`;
      const pre = P ? `이미 들어간 ${josa(digitList(digitsOf(P)), '을', '를')} 포함하는 ` : '';
      const list = cs.length <= 6 ? `${pre}조합은 ${comboList(cs)}${cs.length === 1 ? '뿐이에요' : '예요'}.` : `${pre}조합이 ${cs.length}가지인데, 어느 조합에도 없는 숫자가 있어요.`;
      l3 = `${list} 그래서 ${runLeftText(st, s, ctx)}`;
      break;
    }
    case 'kakuro-hidden-single':
      l1 = `${runObj} 보세요.`;
      l2 = `이 줄에 꼭 들어가야 하는 숫자 ${josaD(d, '이', '가')} 갈 수 있는 칸이 하나뿐이에요 — 줄 안 숨은 싱글.`;
      l3 = `칸 후보와 맞는 조합(${comboList(s.kept ?? [])})에는 모두 ${josaD(d, '이', '가')} 들어 있어요. 그런데 이 줄에서 ${josaD(d, '이', '가')} 들어갈 수 있는 빈칸은 ${cellName(ctx, s.place!.cell)}뿐이에요. ${placeText(ctx, s)}`;
      break;
    case 'kakuro-combo-cross': {
      const all = s.combos ?? [], kept = s.kept ?? [];
      const gone = all.filter((c) => !kept.includes(c));
      l1 = `${runObj} 보세요.`;
      l2 = '조합 목록을 칸 후보(교차하는 줄에서 온 제한)와 맞춰 보세요 — 조합 교차 소거.';
      const why = gone.length && gone.length <= 6
        ? `${josa(`조합 ${comboList(gone)}`, '은', '는')} 필요한 숫자를 놓을 칸이 없어 빠지고 ${comboList(kept)}만 남아요.`
        : `칸 후보와 맞는 조합은 ${comboList(kept)}뿐이에요.`;
      if (s.pair) {
        const run2 = run!;
        const empties = run2.cells.filter((c) => !st.values[c]);
        const left = run2.sum - run2.cells.reduce((a, c) => a + st.values[c], 0);
        l3 = `${why} 남은 두 칸 ${josa(cellList(ctx, empties), '은', '는')} 합이 ${josaD(left, '이어야', '여야')} 해서, 한 칸의 후보에 맞는 짝(${left} − 그 수)이 다른 칸 후보에 없으면 지울 수 있어요. ${byDigitText(ctx, s.elim!)}`;
      } else {
        l3 = `${why} 남은 조합의 숫자를 빈칸 후보에 맞게 놓아 보면 어디에도 쓰이지 않는 후보가 있어요. ${byDigitText(ctx, s.elim!)}`;
      }
      break;
    }
    case 'kakuro-naked-pair':
    case 'kakuro-naked-triple':
      l1 = `${runObj} 보세요.`;
      l2 = `이 줄에 ${josa(name, '이', '가')} 있어요.`;
      l3 = `${cellList(ctx, s.pattern)}에는 ${digitList(s.digits ?? [])}만 들어갈 수 있어서 이 ${s.pattern.length}칸이 그 숫자들을 나눠 가져요. 그래서 같은 줄의 다른 칸에서는 그 숫자들을 지울 수 있어요. ${byDigitText(ctx, s.elim!)}`;
      break;
    case 'kakuro-run-fit':
      l1 = `${runObj} 보세요.`;
      l2 = '긴 줄의 조합마다 숫자를 빈칸에 실제로 나눠 놓아 보세요 — 긴 줄 배치 맞추기.';
      l3 = `칸 후보와 맞는 조합은 ${comboList(s.kept ?? [])}예요. 조합마다 숫자를 빈칸 후보에 맞게 하나씩 나눠 놓아 보면, 어떤 배치에서도 쓰이지 않는 후보가 있어요. ${byDigitText(ctx, s.elim!)}`;
      break;
    case 'kakuro-region-sum':
      l1 = `색칠된 영역(${s.region!.band}에서 검은 칸으로 막힌 부분)을 보세요.`;
      l2 = `영역의 가로줄 합과 세로줄 합을 비교해 보세요 — 영역 합 빼기.`;
      l3 = regionText(ctx, s);
      break;
    case 'kakuro-assume': {
      const a = s.assume!;
      const c = cellName(ctx, a.cell);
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

export function mistakeHint(rec: Rec, st: KakuroState): Hint<KakuroMove> | null {
  const ctx = makeCtx(rec.puzzle);
  const sol = rec.solution;
  const wrong = ctx.whites.find((c) => st.values[c] && st.values[c] !== Number(sol[c]));
  if (wrong !== undefined) {
    const runs = ctx.runOf[wrong].map((id) => `run${id}`);
    return {
      kind: 'mistake',
      level1: { text: `판에 틀린 숫자가 있어요. 표시한 가로·세로 줄을 확인해 보세요.`, mark: { units: runs } },
      level2: { text: `${cellName(ctx, wrong)}의 숫자가 정답과 달라요.`, mark: { cells: [wrong] } },
      level3: { text: `${cellName(ctx, wrong)}의 ${josaD(st.values[wrong], '을', '를')} 지우세요.`, mark: { cells: [wrong] }, apply: { t: 'set', cell: wrong, d: 0 } },
    };
  }
  const bad = ctx.whites.find((c) => !st.values[c] && st.notes[c] && !(st.notes[c] & bit(Number(sol[c]))));
  if (bad !== undefined) {
    const runs = ctx.runOf[bad].map((id) => `run${id}`);
    const basic = basicCandidates(ctx, st.values)[bad];
    return {
      kind: 'mistake',
      level1: { text: '메모 중에 정답 후보가 빠진 칸이 있어요. 표시한 가로·세로 줄을 확인해 보세요.', mark: { units: runs } },
      level2: { text: `${cellName(ctx, bad)}의 메모에서 들어가야 할 후보가 지워졌어요.`, mark: { cells: [bad] } },
      level3: { text: `${cellName(ctx, bad)}의 메모를 다시 채웁니다.`, mark: { cells: [bad] }, apply: { t: 'setNotes', cell: bad, mask: basic } },
    };
  }
  return null;
}

export const kakuroHints: HintProvider<KakuroPuzzle, KakuroSolution, KakuroState, KakuroMove> = {
  next(rec, st) {
    const m = mistakeHint(rec, st);
    if (m) return m;
    const ctx = makeCtx(rec.puzzle);
    if (ctx.whites.every((c) => st.values[c] > 0)) return null;
    const s = stateFromPlayer(ctx, st);
    const step = nextStep(ctx, s);
    if (step) return describeStep(ctx, s, step);
    const c = ctx.whites.find((x) => !st.values[x])!;
    const d = Number(rec.solution[c]);
    return {
      kind: 'deduction',
      level1: { text: `${josa(cellName(ctx, c), '을', '를')} 보세요.`, mark: { cells: [c] } },
      level2: { text: '지금 메모 상태에서는 기법으로 바로 이어지는 수를 찾지 못했어요.', mark: { cells: [c] } },
      level3: { text: `${cellName(ctx, c)}에는 ${josaD(d, '이', '가')} 들어갑니다.`, mark: { cells: [c], place: [{ cell: c, value: d }] }, apply: { t: 'set', cell: c, d } },
    };
  },
};
