/**
 * 스도쿠 3단계 힌트: 논리 솔버로 "현재 판에서 가능한 다음 한 수"를 계산한다.
 * 플레이어 판에 틀린 숫자(또는 정답 후보가 빠진 메모)가 있으면 그것부터 알려 준다.
 * 변형(대각선·짝홀·킬러)도 같은 솔버를 문제 구조(geo)와 함께 쓴다.
 */
import { josa } from '../../core/korean';
import type { Hint, HintProvider } from '../../core/types';
import {
  bit, boxOf, cellList, cellName, CLASSIC, digitList, type Geo, geometryOf, ieyo, josaD, josaList, josaRo, parseGrid,
  unitName, unitObj,
} from './grid';
import { basicCandidates, type CageInfo, type LState, nextStep, type Step } from './logic/techniques';
import type { SudokuMove, SudokuState } from './model';
import { techniqueInfo } from './techniqueInfo';
import type { SudokuPuzzle, SudokuSolution } from './validator';

/** 플레이어 판 → 솔버 상태 (메모가 있는 칸은 메모를 후보로 존중) */
export function stateFromPlayer(st: SudokuState, geo: Geo = CLASSIC): LState {
  const cands = basicCandidates(st.values, geo);
  for (let c = 0; c < 81; c++) if (!st.values[c] && st.notes[c]) cands[c] &= st.notes[c];
  return geo === CLASSIC ? { values: st.values.slice(), cands } : { values: st.values.slice(), cands, geo };
}

function elimText(step: Step): string {
  const byDigit = new Map<number, number[]>();
  for (const e of step.elim ?? []) byDigit.set(e.digit, [...(byDigit.get(e.digit) ?? []), e.cell]);
  return [...byDigit].map(([d, cells]) => `${cellList(cells)}에서 ${josaD(d, '이', '가')} 지워집니다`).join(', ') + '.';
}

const COUNT_KO = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];

/** 조합 목록 → "1과 2뿐이에요" / "1+2+6, 1+3+5 중 하나예요" */
function comboText(combos: number[][]): string {
  if (combos.length === 1) {
    const ds = combos[0];
    if (ds.length === 1) return `${ds[0]}뿐이에요`;
    if (ds.length === 2) return `${josaD(ds[0], '과', '와')} ${ds[1]}뿐이에요`;
    return `${digitList(ds)}뿐이에요`;
  }
  if (combos.length > 6) return `${combos.slice(0, 5).map((c) => c.join('+')).join(', ')} 등 ${combos.length}가지예요`;
  return `${combos.map((c) => c.join('+')).join(', ')} 중 하나예요`;
}

function cageWhy(step: Step, ci: CageInfo): string {
  const placed = ci.cells.filter((c) => !ci.open.includes(c));
  const n = ci.open.length;
  switch (ci.kind) {
    case 'last':
      return `합이 ${ci.total}인 케이지에 빈칸이 하나만 남았어요. 이미 놓인 ${cellList(placed)}의 합 ${josaD(ci.total - ci.rest, '을', '를')} 빼면 ${ci.total} − ${ci.total - ci.rest} = ${ci.rest}.`;
    case 'restrict': {
      const head = placed.length
        ? `합이 ${ci.total}인 케이지에서 이미 놓인 숫자를 빼면 남은 ${COUNT_KO[n]} 칸의 합은 ${ci.rest}이고, 가능한 조합은 ${comboText(ci.combos)}.`
        : `합이 ${ci.total}인 ${COUNT_KO[n]} 칸 케이지는 ${comboText(ci.combos)}.`;
      return `${head} 조합과 각 칸의 후보를 맞춰 보면 쓸 수 없는 후보가 생겨요.`;
    }
    case 'required': {
      const d = ci.digit!;
      return `합이 ${ci.total}인 케이지의 가능한 조합(${ci.combos.map((c) => c.join('+')).join(', ')})에는 모두 ${josaD(d, '이', '가')} 들어 있어요. 케이지 안에서 ${josaD(d, '이', '가')} 올 수 있는 칸(${cellList(ci.holders!)})을 모두 보는 칸에는 ${josaD(d, '이', '가')} 들어갈 수 없어요.`;
    }
    case 'innie':
    case 'outie': {
      const k = ci.regionSum! / 45;
      const sumHead = `${ci.region} 전체의 합은 ${k > 1 ? `45×${k} = ` : ''}${ieyo(ci.regionSum!)}. 이 안에 완전히 들어 있는 케이지들의 합이 ${ci.insideSum}이니`;
      const innieSum = ci.regionSum! - ci.insideSum!;
      let body = ci.kind === 'innie'
        ? `${sumHead}, 밖으로 걸친 케이지의 안쪽 칸(${cellList(ci.cells)}) 합은 ${ci.regionSum} − ${ci.insideSum} = ${ieyo(innieSum)}.`
        : `${sumHead}, 걸친 케이지의 안쪽 칸 합은 ${ieyo(innieSum)}. 걸친 케이지 전체의 합이 ${ci.partialSum}이므로 바깥으로 삐져나온 칸(${cellList(ci.cells)})의 합은 ${ci.partialSum} − ${innieSum} = ${ieyo(ci.total)}.`;
      if (ci.rest !== ci.total) body += ` 이미 놓인 숫자를 빼면 ${cellList(ci.open)}의 합은 ${ieyo(ci.rest)}.`;
      if (n > 1) body += ` 각 칸의 후보로 합 ${josaD(ci.rest, '을', '를')} 만드는 경우는 ${comboText(ci.combos)}.`;
      void step;
      return body;
    }
  }
}

/** 칸이 함께 보는 범위 (변형별) */
function peerWord(geo: Geo): string {
  return geo.variant === 'diagonal' ? '행·열·상자·대각선' : geo.variant === 'killer' ? '행·열·상자·케이지' : '행·열·상자';
}

export function describeStep(step: Step, geo: Geo = CLASSIC): Hint<SudokuMove> {
  const d = step.digits[0];
  const u0 = step.units[0];
  const name = techniqueInfo(step.tech)?.name ?? step.tech;
  const apply: SudokuMove = step.place
    ? { t: 'set', cell: step.place.cell, d: step.place.digit }
    : { t: 'eliminate', items: step.elim ?? [] };
  const result = step.place
    ? `그래서 ${cellName(step.place.cell)}에 ${josaD(step.place.digit, '이', '가')} 들어갑니다.`
    : `그래서 ${elimText(step)}`;
  const mark3 = {
    pattern: step.pattern, units: step.units.map(unitName),
    eliminate: step.elim, place: step.place ? [{ cell: step.place.cell, value: step.place.digit }] : undefined,
  };
  const pw = peerWord(geo);
  let l1 = '';
  let l2 = '';
  let why = '';
  let mark1: Hint['level1']['mark'] = { units: step.units.map(unitName) };
  switch (step.tech) {
    case 'full-house':
      l1 = `${unitObj(u0)} 보세요.`;
      l2 = `${unitName(u0)}에 빈칸이 하나만 남았어요 — 마지막 칸(풀 하우스).`;
      why = `${unitName(u0)}에서 빠진 숫자는 ${d}뿐이에요.`;
      break;
    case 'hidden-single': {
      l1 = `${unitObj(u0)} 보세요.`;
      l2 = `${unitName(u0)}에서 숫자 ${josaD(d, '이', '가')} 들어갈 수 있는 칸이 하나뿐이에요 — 히든 싱글.`;
      const greyBlocked = geo.variant === 'evenodd' && d % 2 === 1 && geo.even.some((c) => geo.units[u0].includes(c));
      why = `${unitName(u0)}의 다른 칸은 같은 ${pw}에 이미 ${josaD(d, '이', '가')} 있${greyBlocked ? '거나 짝수만 들어가는 회색 칸이어서' : '어서'} 들어갈 수 없어요.`;
      break;
    }
    case 'naked-single': {
      l1 = '이 칸을 보세요.';
      mark1 = { cells: step.pattern };
      l2 = '이 칸에 들어갈 수 있는 숫자가 하나뿐이에요 — 네이키드 싱글.';
      const grey = geo.variant === 'evenodd' && geo.even.includes(step.pattern[0]);
      why = grey
        ? `이 칸은 회색 칸이라 짝수만 들어갈 수 있고, 같은 ${pw}에 ${josaD(d, '을', '를')} 뺀 나머지 짝수가 모두 있어요.`
        : `이 칸이 속한 ${pw}에 ${josaD(d, '을', '를')} 뺀 나머지 숫자가 모두 있어요.`;
      break;
    }
    case 'pointing':
      l1 = `${unitObj(u0)} 보세요.`;
      l2 = `이 상자에 숫자 ${d}의 포인팅이 있어요.`;
      why = `${unitName(u0)}에서 ${josaD(d, '이', '가')} 들어갈 수 있는 칸(${cellList(step.pattern)})이 모두 ${unitName(step.units[1])} 위에 있어요.`;
      break;
    case 'box-line':
      l1 = `${unitObj(u0)} 보세요.`;
      l2 = `${unitName(u0)}에 숫자 ${d}의 박스-라인 리덕션이 있어요.`;
      why = `${unitName(u0)}에서 ${josaD(d, '이', '가')} 들어갈 수 있는 칸(${cellList(step.pattern)})이 모두 ${unitName(step.units[1])} 안에 있어요.`;
      break;
    case 'naked-pair':
    case 'naked-triple':
      l1 = `${unitObj(u0)} 보세요.`;
      l2 = `${unitName(u0)}에 ${name}가 있어요.`;
      why = `${cellList(step.pattern)}에는 ${digitList(step.digits)}만 들어갈 수 있어서 이 칸들이 그 숫자들을 나눠 가져요.`;
      break;
    case 'hidden-pair':
    case 'hidden-triple':
      l1 = `${unitObj(u0)} 보세요.`;
      l2 = `${unitName(u0)}에 ${name}가 있어요.`;
      why = `${unitName(u0)}에서 ${josaList(step.digits, '은', '는')} ${cellList(step.pattern)}에만 들어갈 수 있어요. 이 칸들의 다른 후보는 답이 될 수 없어요.`;
      break;
    case 'x-wing':
    case 'swordfish': {
      const base = step.info?.base ?? [];
      const cover = step.info?.cover ?? [];
      l1 = `숫자 ${d}의 후보를 ${base.map(unitName).join(', ')}에서 보세요.`;
      l2 = `숫자 ${josaRo(d)} ${step.tech === 'x-wing' ? 'X-윙이' : '소드피시가'} 만들어져요.`;
      why = `${base.map(unitName).join('·')}에서 ${josaD(d, '이', '가')} 들어갈 자리가 모두 ${cover.map(unitName).join('·')} 안에 있어요. 즉, 이 ${cover.length}줄의 ${josaD(d, '은', '는')} 이 칸들에만 들어가요.`;
      mark3.units = [...base, ...cover].map(unitName);
      break;
    }
    case 'xy-wing': {
      const [p, q1, q2] = step.pattern;
      const [x, y, z] = step.digits;
      l1 = '후보가 두 개뿐인 이 세 칸을 보세요.';
      mark1 = { cells: step.pattern };
      l2 = 'XY-윙이 있어요.';
      why = `중심 ${cellName(p)}이 ${x}면 ${cellName(q1)}이 ${z}, ${y}면 ${cellName(q2)}이 ${z}. 어느 쪽이든 두 날개 중 하나는 ${ieyo(z)}.`;
      break;
    }
    case 'remote-pair': {
      const ch = step.pattern;
      l1 = `후보가 ${digitList(step.digits)} 두 개뿐인 칸들을 보세요.`;
      mark1 = { cells: ch };
      l2 = `${digitList(step.digits)} 리모트 페어 사슬이 있어요.`;
      why = `이 칸들은 서로 보면서 ${josaD(step.digits[0], '과', '와')} ${josaD(step.digits[1], '을', '를')} 번갈아 가져요. 양 끝 ${cellName(ch[0])}과 ${cellName(ch[ch.length - 1])}은 서로 다른 숫자예요.`;
      break;
    }
    case 'x-chain': {
      const ch = step.pattern;
      l1 = `숫자 ${d}의 후보 자리를 따라가 보세요.`;
      mark1 = { cells: ch };
      l2 = `숫자 ${josaRo(d)} X-체인이 이어져요.`;
      why = `${cellName(ch[0])}이 ${josaD(d, '이', '가')} 아니면 사슬을 따라 ${cellName(ch[ch.length - 1])}이 ${josaD(d, '이', '가')} 돼요. 둘 중 하나는 반드시 ${ieyo(d)}.`;
      break;
    }
    case 'cage-combo': {
      const ci = step.info!.cage!;
      l1 = `합이 ${ci.total}인 케이지를 보세요.`;
      mark1 = { cells: ci.cells };
      l2 = ci.kind === 'last'
        ? '케이지에 빈칸이 하나만 남았어요 — 케이지 조합.'
        : ci.kind === 'required'
          ? `케이지 조합: 이 케이지에는 ${josaD(ci.digit!, '이', '가')} 꼭 들어가요.`
          : `케이지 조합: 합 ${josaD(ci.rest, '을', '를')} 만드는 숫자 조합을 따져 보세요.`;
      why = cageWhy(step, ci);
      mark3.pattern = ci.cells;
      break;
    }
    case 'innie-outie': {
      const ci = step.info!.cage!;
      l1 = `${josa(ci.region!, '을', '를')} 보세요.`;
      mark1 = { units: step.units.map(unitName) };
      l2 = `45 규칙: ${ci.region} 전체의 합은 ${ieyo(ci.regionSum!)}. 걸친 케이지의 ${ci.kind === 'innie' ? '안쪽' : '바깥쪽'} 칸을 계산해 보세요.`;
      why = cageWhy(step, ci);
      mark3.pattern = ci.cells;
      break;
    }
  }
  return {
    kind: 'deduction',
    level1: { text: l1, mark: mark1 },
    level2: { text: l2, techniqueId: step.tech, mark: { ...mark1, pattern: step.pattern } },
    level3: { text: `${why} ${result}`, mark: mark3, apply },
  };
}

export function mistakeHint(rec: { solution: string; puzzle: SudokuPuzzle }, st: SudokuState): Hint<SudokuMove> | null {
  const sol = parseGrid(rec.solution);
  const givens = parseGrid(rec.puzzle.grid);
  const wrong = st.values.findIndex((v, i) => v && !givens[i] && v !== sol[i]);
  if (wrong >= 0) {
    return {
      kind: 'mistake',
      level1: { text: `판에 틀린 숫자가 있어요. ${boxOf(wrong) + 1}번 상자를 확인해 보세요.`, mark: { units: [unitName(18 + boxOf(wrong))] } },
      level2: { text: `${cellName(wrong)}의 숫자가 정답과 달라요.`, mark: { cells: [wrong] } },
      level3: { text: `${cellName(wrong)}의 ${josaD(st.values[wrong], '을', '를')} 지우세요.`, mark: { cells: [wrong] }, apply: { t: 'set', cell: wrong, d: 0 } },
    };
  }
  const badNote = st.notes.findIndex((m, i) => !st.values[i] && m && !(m & bit(sol[i])));
  if (badNote >= 0) {
    const basic = basicCandidates(st.values, geometryOf(rec.puzzle))[badNote];
    return {
      kind: 'mistake',
      level1: { text: `메모 중에 정답 후보가 빠진 칸이 있어요. ${boxOf(badNote) + 1}번 상자를 확인해 보세요.`, mark: { units: [unitName(18 + boxOf(badNote))] } },
      level2: { text: `${cellName(badNote)}의 메모에서 들어가야 할 후보가 지워졌어요.`, mark: { cells: [badNote] } },
      level3: { text: `${cellName(badNote)}의 메모를 다시 채웁니다.`, mark: { cells: [badNote] }, apply: { t: 'setNotes', cell: badNote, mask: basic } },
    };
  }
  return null;
}

export const sudokuHints: HintProvider<SudokuPuzzle, SudokuSolution, SudokuState, SudokuMove> = {
  next(rec, st) {
    const m = mistakeHint(rec, st);
    if (m) return m;
    const geo = geometryOf(rec.puzzle);
    const step = nextStep(stateFromPlayer(st, geo));
    return step ? describeStep(step, geo) : null;
  },
};
