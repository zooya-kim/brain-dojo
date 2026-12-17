/**
 * 참말·거짓말. 유일성 = 2ⁿ 진리표 전수 검사. 등급 = 사람 방식 풀이기에서 필요한 경우 나누기 깊이 + 인원·진술 종류.
 *   R1: 5명, 거짓말쟁이 수 공개, 조건문 없음, 경우 나누기 1회 이상·깊이 ≤ 1
 *   R2: 6명, 거짓말쟁이 수 공개, 단순 조건문(…라면 …) 1개 이상, 경우 나누기 1회 이상·깊이 ≤ 1
 *   R3: 7명, 거짓말쟁이 수 미공개, 중첩 조건 없음, 경우 나누기 1회 이상, 깊이 ≤ 1
 *   R4: 7명, 거짓말쟁이 수 미공개, 중첩 조건문(조건·결론이 두 사람 이상/인원수) 1개 이상,
 *       깊이 2 경우 나누기가 필요하거나 경우 나누기 2회 이상
 */
import { josa } from '../../../core/korean';
import type { GradeResult, Grader, Hint, HintProvider, PlayModel, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../common/def';
import {
  consistentAssignments, countWord, evalStmt, isNested, kindWord, mentionMask, nextStep, popcount, solve, stmtText,
  TECH_RANK, type Known, type Step,
} from './logic';
import type { LiarsMove, LiarsPuzzle, LiarsSolution, LiarsState } from './types';

const toMask = (s: LiarsSolution) => s.reduce((m, h, i) => (h ? m | (1 << i) : m), 0);

const validator: Validator<LiarsPuzzle, LiarsSolution> = {
  countSolutions: (p, limit) => consistentAssignments(p, limit).length,
  isSolution: (p, s) => {
    const n = p.names.length;
    if (!Array.isArray(s) || s.length !== n) return false;
    const h = toMask(s);
    if (p.liars !== null && n - popcount(h) !== p.liars) return false;
    return p.stmts.every((st, i) => evalStmt(st, h, n) === s[i]);
  },
};

export function gradeLiars(p: LiarsPuzzle): GradeResult | null {
  const r = solve(p);
  if (!r.solved) return null;
  const n = p.names.length;
  const counts: Record<string, number> = {};
  let depth = 0, cases = 0, score = 0;
  for (const s of r.steps) {
    counts[s.tech] = (counts[s.tech] ?? 0) + 1;
    depth = Math.max(depth, TECH_RANK[s.tech]);
    if (s.tech === 'case1' || s.tech === 'case2') cases++;
    score += s.tech === 'case2' ? 20 + (s.assume?.chain.length ?? 0) : s.tech === 'case1' ? 6 + (s.assume?.chain.length ?? 0) * 0.5 : 1;
  }
  const hasIf = p.stmts.some((s) => s.k === 'if');
  const nested = p.stmts.some(isNested);
  let tier: Round | null = null;
  if (n === 5 && p.liars !== null && !hasIf && depth <= 1 && cases >= 1) tier = 1;
  else if (n === 6 && p.liars !== null && hasIf && !nested && depth <= 1 && cases >= 1) tier = 2;
  else if (n === 7 && p.liars === null && !nested && depth <= 1 && cases >= 1) tier = 3;
  else if (n === 7 && p.liars === null && nested && (depth === 2 || cases >= 2)) tier = 4;
  if (!tier) return null;
  return { tier, hardest: depth === 2 ? 'case2' : depth === 1 ? 'case1' : 'direct', techniqueCounts: counts, score: Math.round(score * 10) / 10 };
}

const grader: Grader<LiarsPuzzle> = { grade: gradeLiars };

const model: PlayModel<LiarsPuzzle, LiarsSolution, LiarsState, LiarsMove> = {
  init: (rec) => ({ marks: rec.puzzle.names.map(() => 0) }),
  apply: (st, m) => {
    if (m.t !== 'mark' || st.marks[m.i] === undefined || st.marks[m.i] === m.v || ![0, 1, 2].includes(m.v)) return st;
    const marks = st.marks.slice();
    marks[m.i] = m.v;
    return { marks };
  },
  check: (rec, st) => {
    const complete = st.marks.every((v) => v !== 0);
    return { complete, correct: complete && st.marks.every((v, i) => (v === 1) === rec.solution[i]) };
  },
  solved: (rec) => ({ marks: rec.solution.map((h) => (h ? 1 : 2)) }),
};

// ── 힌트 ─────────────────────────────────────────
const quote = (p: LiarsPuzzle, i: number) => `“${stmtText(p, i).replace(/\.$/, '')}”`;
const top = (p: LiarsPuzzle, i: number) => josa(p.names[i], '은', '는');
const subj = (p: LiarsPuzzle, i: number) => josa(p.names[i], '이', '가');

function viaShort(p: LiarsPuzzle, s: Step): string {
  if (s.tech === 'count') return '거짓말쟁이 수';
  if (s.tech === 'case1' || s.tech === 'case2') return '경우 나누기';
  return `${p.names[s.via]}의 말`;
}

function contraText(p: LiarsPuzzle, via: number): string {
  return via < 0 ? '거짓말쟁이 수가 맞지 않게 돼요' : `${p.names[via]}의 말 ${josa(quote(p, via), '과', '와')} 앞뒤가 맞지 않게 돼요`;
}

/** 한 수의 이유 (사람이 읽는 문장) */
export function explainStep(p: LiarsPuzzle, s: Step, k: Known): string {
  const n = p.names.length;
  const res = `${top(p, s.who)} ${kindWord(s.val)}예요.`;
  if (s.tech === 'count') {
    const L = p.liars ?? 0;
    return s.val
      ? `거짓말쟁이는 ${countWord(p, L)}인데 이미 ${countWord(p, L)}이 정해졌어요. 그러니 남은 ${top(p, s.who)} 참말쟁이예요.`
      : `참말쟁이는 ${countWord(p, n - L)}인데 이미 다 정해졌어요. 그러니 남은 ${top(p, s.who)} 거짓말쟁이예요.`;
  }
  if (s.tech === 'direct') {
    const i = s.via, S = p.names[i];
    const known = k.hm | k.lm;
    const spKnown = ((known >> i) & 1) === 1;
    const ment = mentionMask(p.stmts[i], n);
    if (s.who === i && !((ment >> i) & 1) && (ment & ~known) === 0) {
      const truth = evalStmt(p.stmts[i], k.hm, n);
      return `이미 정해진 사람들로 보면 ${S}의 말 ${josa(quote(p, i), '은', '는')} ${truth ? '사실이에요' : '거짓이에요'}. 그러니 ${res}`;
    }
    if (spKnown && s.who !== i) {
      const sv = ((k.hm >> i) & 1) === 1;
      return `${top(p, i)} ${kindWord(sv)}이므로 ${S}의 말 ${josa(quote(p, i), '은', '는')} ${sv ? '사실이어야' : '거짓이어야'} 해요. 그러려면 ${res}`;
    }
    return `${S}의 말 ${josa(quote(p, i), '을', '를')} 따져 보면, ${subj(p, s.who)} ${kindWord(s.val)}일 때만 앞뒤가 맞아요. 그러니 ${res}`;
  }
  // 경우 나누기
  const a = s.assume!;
  const chain = a.chain.slice(0, 6).map((c) => `${top(p, c.who)} ${kindWord(c.val)}(${viaShort(p, c)})`);
  const more = a.chain.length > 6 ? ' …' : '';
  const mid = chain.length ? `${chain.join(' → ')}${more}, 그러면 결국 ` : '곧바로 ';
  const deep = s.tech === 'case2' ? ' (그 안에서 한 번 더 경우를 나눠야 해요)' : '';
  return `${subj(p, a.who)} ${kindWord(a.val)}라고 가정하면${deep}: ${mid}${contraText(p, a.contra)}. 가정이 틀렸으니 ${top(p, s.who)} ${kindWord(s.val)}예요.`;
}

function knownFromMarks(marks: number[]): Known {
  let hm = 0, lm = 0;
  marks.forEach((v, i) => {
    if (v === 1) hm |= 1 << i;
    else if (v === 2) lm |= 1 << i;
  });
  return { hm, lm };
}

const hints: HintProvider<LiarsPuzzle, LiarsSolution, LiarsState, LiarsMove> = {
  next(rec, st): Hint<LiarsMove> | null {
    const p = rec.puzzle;
    const n = p.names.length;
    const sol = rec.solution;
    const wrong = st.marks.map((v, i) => (v !== 0 && (v === 1) !== sol[i] ? i : -1)).filter((i) => i >= 0);
    if (wrong.length) {
      const x = wrong[0];
      const k = knownFromMarks(st.marks);
      // 지금 표시대로면 앞뒤가 안 맞는 진술
      let bad = -1;
      for (let i = 0; i < n && bad < 0; i++) {
        const scope = mentionMask(p.stmts[i], n) | (1 << i);
        if ((scope & ~(k.hm | k.lm)) === 0 && evalStmt(p.stmts[i], k.hm, n) !== (((k.hm >> i) & 1) === 1)) bad = i;
      }
      return {
        kind: 'mistake',
        level1: { text: '표시한 것 중에 틀린 것이 있어요.', mark: {} },
        level2: {
          text: bad >= 0
            ? `지금 표시대로라면 ${p.names[bad]}의 말 ${josa(quote(p, bad), '과', '와')} 앞뒤가 맞지 않아요. ${p.names[x]}의 표시를 다시 보세요.`
            : `${p.names[x]}의 표시를 다시 생각해 보세요.`,
          mark: { cells: [x], units: bad >= 0 ? [`s${bad}`] : [] },
        },
        level3: { text: `${top(p, x)} ${kindWord(sol[x])}예요. 표시를 고쳐 보세요.`, mark: { cells: [x] }, apply: { t: 'mark', i: x, v: sol[x] ? 1 : 2 } },
      };
    }
    if (st.marks.every((v) => v !== 0)) return null;
    const k = knownFromMarks(st.marks);
    const s = nextStep(p, k);
    if (!s || 'contra' in s) {
      const x = st.marks.findIndex((v) => v === 0);
      return {
        kind: 'deduction',
        level1: { text: `${p.names[x]}부터 정해 보세요.`, mark: { cells: [x] } },
        level2: { text: '한 사람을 참말쟁이라고 가정하고 모든 말이 앞뒤가 맞는지 따져 보세요.', mark: { cells: [x] } },
        level3: { text: `${top(p, x)} ${kindWord(sol[x])}예요.`, mark: { cells: [x] }, apply: { t: 'mark', i: x, v: sol[x] ? 1 : 2 } },
      };
    }
    const apply: LiarsMove = { t: 'mark', i: s.who, v: s.val ? 1 : 2 };
    const why = explainStep(p, s, k);
    if (s.tech === 'case1' || s.tech === 'case2') {
      const a = s.assume!;
      return {
        kind: 'deduction',
        level1: { text: `${p.names[a.who]}에 대해 생각해 보세요.`, mark: { cells: [a.who] } },
        level2: {
          text: `경우 나누기: ${subj(p, a.who)} ${kindWord(a.val)}라고 가정하고 다른 사람들의 말을 따라가 보세요.${s.tech === 'case2' ? ' 가정 안에서 한 번 더 나눠야 할 수 있어요.' : ''}`,
          techniqueId: s.tech,
          mark: { cells: [a.who] },
        },
        level3: { text: why, mark: { cells: [s.who], units: a.contra >= 0 ? [`s${a.contra}`] : [] }, apply },
      };
    }
    if (s.tech === 'count') {
      return {
        kind: 'deduction',
        level1: { text: '문제에서 알려 준 거짓말쟁이 수를 떠올려 보세요.', mark: {} },
        level2: { text: '이미 정해진 사람 수를 세어 보세요.', techniqueId: 'count', mark: {} },
        level3: { text: why, mark: { cells: [s.who] }, apply },
      };
    }
    return {
      kind: 'deduction',
      level1: { text: `${p.names[s.via]}의 말을 보세요.`, mark: { units: [`s${s.via}`] } },
      level2: {
        text: ((k.hm | k.lm) >> s.via) & 1
          ? `${top(p, s.via)} 이미 정해졌어요. 그 말이 사실인지 거짓인지에 따라 누가 정해지나요?`
          : `이미 정해진 사람들로 ${p.names[s.via]}의 말이 참인지 거짓인지 따져 보세요.`,
        techniqueId: 'direct',
        mark: { units: [`s${s.via}`] },
      },
      level3: { text: why, mark: { cells: [s.who], units: [`s${s.via}`] }, apply },
    };
  },
};

export const def: BrainDef = {
  type: 'liars',
  nameKo: '참말·거짓말',
  rulesKo: [
    '모든 사람은 참말쟁이(항상 참말만 함) 아니면 거짓말쟁이(항상 거짓말만 함)예요.',
    '각자의 말을 따져 보고 모든 사람이 어느 쪽인지 표시하세요. 답은 하나뿐이에요.',
    '‘같은 편’은 둘 다 참말쟁이이거나 둘 다 거짓말쟁이라는 뜻이에요. ‘우리’는 말한 사람을 포함한 모두예요.',
    '‘…라면 …’이라는 말은 앞부분이 맞는데 뒷부분이 틀릴 때만 거짓이에요. 앞부분이 틀리면 그 말은 참이에요.',
    '모두 표시한 뒤 ‘정답 확인’을 누르세요.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: false,
};
