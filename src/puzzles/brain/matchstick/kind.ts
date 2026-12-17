/**
 * 성냥개비: 정해진 개수의 개비를 옮겨 올바른 등식 / 조건에 맞는 정사각형 도형을 만든다.
 * 검증 = 1~k 개 옮기기 전수 탐색에서 목표 배치가 정확히 하나.
 *
 * 등급 (퍼즐 JSON 만으로 결정):
 *   R1 등식, 1개 옮기기 — 해가 두 기호 사이 이동이거나 연산 기호·등호를 바꾸는 것 (한 숫자 안 이동은 제외)
 *   R2 등식, 2개 옮기기
 *   R3 도형, 2개 옮기기, 정사각형 개수만
 *   R4 도형, 2~3개 옮기기 + 추가 조건(모두 같은 크기 / 개비 공유 금지). 조건이 없으면 해가 여럿이어야 함
 * 세부 점수 = 그럴듯한 오답 수 + log2(탐색 공간)
 */
import type { GradeResult, Grader, HintMark, PlayModel, PuzzleRecord, Round, Validator } from '../../../core/types';
import { fixedHints } from '../common/answer';
import type { BrainDef } from '../common/def';
import { analyze, eqSlots, isGoal, movedCount, positionCount, sameSet, slotOfPos, sortNum, toCfg, type Found } from './logic';
import { changeText, composition, eqChanges, eqSolText, iEyo, symJosa, symRo } from './texts';
import type { MatchMove, MatchPuzzle, MatchSolution, MatchState, ShapePuzzle } from './types';

type Rec = PuzzleRecord<MatchPuzzle, MatchSolution>;

const validator: Validator<MatchPuzzle, MatchSolution> = {
  countSolutions(p, limit) {
    const a = analyze(p, limit);
    return a.solutions.length + (a.startIsGoal ? 1 : 0);
  },
  isSolution(p, s) {
    const total = positionCount(p);
    if (!Array.isArray(s) || s.length !== p.sticks.length) return false;
    if (s.some((x) => !Number.isInteger(x) || x < 0 || x >= total) || new Set(s).size !== s.length) return false;
    if (movedCount(p.sticks, s) !== p.k) return false;
    return isGoal(p, toCfg(total, s));
  },
};

const round2 = (x: number) => Math.round(x * 100) / 100;

export function gradeMatch(p: MatchPuzzle): GradeResult | null {
  const a = analyze(p);
  if (a.startIsGoal || a.solutions.length !== 1) return null;
  const sol = a.solutions[0];
  if (sol.removed.length !== p.k) return null;
  let tier: Round;
  let hardest: string;
  if (p.kind === 'eq') {
    if (p.k === 1) {
      const s1 = slotOfPos(p.layout, sol.removed[0]);
      const s2 = slotOfPos(p.layout, sol.added[0]);
      const slots = eqSlots(p.layout);
      const op = slots[s1].type === 'o' || slots[s2].type === 'o';
      if (!op && s1 === s2) return null; // 한 숫자 안에서만 옮기는 쉬운 문제
      tier = 1;
      hardest = op ? 'move1-op' : 'move1-cross';
    } else if (p.k === 2) {
      tier = 2;
      hardest = 'move2';
    } else return null;
  } else {
    if (!p.cond) {
      if (p.k !== 2) return null;
      tier = 3;
      hardest = 'shape2';
    } else {
      if (p.k < 2 || p.k > 3) return null;
      // 추가 조건이 실제로 답을 하나로 좁혀야 한다
      if (analyze({ ...p, cond: undefined }, 2).solutions.length < 2) return null;
      tier = 4;
      hardest = `shape-${p.cond}`;
    }
  }
  return {
    tier, hardest,
    techniqueCounts: { nearMiss: a.nearMiss, space: a.space },
    score: round2(a.nearMiss + Math.log2(Math.max(1, a.space))),
  };
}

const grader: Grader<MatchPuzzle> = { grade: gradeMatch };

// ── 놀이 모델 ─────────────────────────────────────
const add = (arr: number[], x: number) => sortNum([...arr, x]);
const del = (arr: number[], x: number) => arr.filter((y) => y !== x);

export const matchModel: PlayModel<MatchPuzzle, MatchSolution, MatchState, MatchMove> = {
  init: (rec) => ({ placed: sortNum(rec.puzzle.sticks), held: null }),
  apply(st, m, rec) {
    const p = rec.puzzle;
    const total = positionCount(p);
    if (m.t === 'pick') {
      if (!st.placed.includes(m.pos)) return st;
      const base = st.held === null ? st.placed : add(st.placed, st.held);
      return { placed: del(base, m.pos), held: m.pos };
    }
    if (m.t === 'drop') {
      if (st.held === null || m.pos < 0 || m.pos >= total || st.placed.includes(m.pos)) return st;
      const placed = add(st.placed, m.pos);
      if (m.pos !== st.held && movedCount(p.sticks, placed) > p.k) return st;
      return { placed, held: null };
    }
    if (m.t === 'set') {
      const s = sortNum(m.sticks);
      if (s.length !== p.sticks.length || s.some((x) => x < 0 || x >= total)) return st;
      if (st.held === null && sameSet(s, st.placed)) return st;
      return { placed: s, held: null };
    }
    return st;
  },
  check(rec, st) {
    const complete = st.held === null && movedCount(rec.puzzle.sticks, st.placed) === rec.puzzle.k;
    return { complete, correct: complete && sameSet(st.placed, sortNum(rec.solution)) };
  },
  solved: (rec) => ({ placed: sortNum(rec.solution), held: null }),
};

/** 저장된 정답에서 옮길 개비 */
export function solutionFound(p: MatchPuzzle, sol: number[]): Found {
  const a = new Set(p.sticks);
  const b = new Set(sol);
  return { removed: p.sticks.filter((x) => !b.has(x)), added: sol.filter((x) => !a.has(x)), sticks: sortNum(sol) };
}

/** 도형: 변 번호 → 이웃한 칸 번호 */
export function cellsOfEdge(p: ShapePuzzle, e: number): number[] {
  const { w, h } = p;
  const out: number[] = [];
  const hCount = (h + 1) * w;
  if (e < hCount) {
    const y = Math.floor(e / w), x = e % w;
    if (y > 0) out.push((y - 1) * w + x);
    if (y < h) out.push(y * w + x);
  } else {
    const i = e - hCount;
    const y = Math.floor(i / (w + 1)), x = i % (w + 1);
    if (x > 0) out.push(y * w + x - 1);
    if (x < w) out.push(y * w + x);
  }
  return out;
}

const hints = fixedHints<MatchPuzzle, MatchSolution, MatchState, MatchMove>((rec: Rec) => {
  const p = rec.puzzle;
  const sol = solutionFound(p, rec.solution);
  const apply: MatchMove = { t: 'set', sticks: sortNum(rec.solution) };
  const mark3: HintMark = { pattern: sol.removed, place: sol.added.map((cell) => ({ cell, value: 1 })) };
  const howMove = p.k === 1 ? '강조한 개비 하나를 점선 자리로 옮기세요.' : `강조한 개비 ${p.k}개를 점선 자리로 옮기세요.`;
  if (p.kind === 'eq') {
    const ch = eqChanges(p, sol);
    const solText = eqSolText(p, sol);
    const cells = ch.map((c) => c.slot);
    const first = ch.find((c) => c.isOp) ?? ch[0];
    const where = ch.map((c) => `‘${c.before === '-' ? '−' : c.before}’`).join(', ');
    const l2 = first.isOp
      ? `${changeText(first)} 바꿔 보세요. ${ch.length > 1 ? '필요한 개비는 다른 기호에서 가져오거나 남는 개비를 다른 기호에 보태요.' : ''}`.trim()
      : `${symJosa(first.before, '을', '를')} ${symRo(first.after)} 바꾸는 것부터 생각해 보세요.`;
    return {
      l1: `표시한 칸(${where})에서 개비가 움직여요. 숫자 사이로, 또는 연산 기호로 옮겨질 수 있어요.`,
      l2,
      l3: `${ch.map(changeText).join(', ')} 바꾸면 정답은 **${solText}**${iEyo(solText).slice(solText.length)}. ${howMove}`,
      techniqueId: undefined,
      apply,
      mark1: { cells },
      mark2: { cells },
      mark3: { ...mark3, cells },
    };
  }
  const cells = [...new Set(sol.removed.flatMap((e) => cellsOfEdge(p, e)))];
  const now = composition(p.w, p.h, p.sticks);
  return {
    l1: `지금은 ${now}가 있어요. 옮길 개비는 표시한 칸 둘레에 있어요.`,
    l2: `옮긴 뒤에는 ${composition(p.w, p.h, rec.solution)}가 돼요. 여러 정사각형이 함께 쓰는 개비를 빼면 한 번에 여러 개가 사라지고, 빈 변을 채우면 새로 생겨요.`,
    l3: howMove,
    apply,
    mark1: { cells },
    mark2: { cells },
    mark3,
  };
});

export const def: BrainDef = {
  type: 'matchstick',
  nameKo: '성냥개비',
  rulesKo: [
    '정해진 개수만큼 성냥개비를 옮겨 올바른 식이나 조건에 맞는 도형을 만듭니다. 개비를 빼거나 더하지 않고 자리만 옮겨요.',
    '개비를 누르면 집어 들고, 점선 자리를 누르면 내려놓아요. 집은 개비를 다시 누르면 제자리로 돌아가요.',
    '숫자는 일곱 막대 모양으로 읽어요. 1은 오른쪽 두 개비, 7은 세 개비, 6과 9는 꼬리까지 여섯 개비예요. 식에는 ‘=’가 하나만 있어야 해요.',
    '도형 문제는 크기가 다른 정사각형도 모두 세고, 어느 정사각형에도 속하지 않는 개비가 남으면 안 돼요.',
    '다 옮겼으면 ‘정답 확인’을 누르세요.',
  ],
  validator,
  grader,
  model: matchModel,
  hints,
  autoCheck: false,
};
