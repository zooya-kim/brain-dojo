/**
 * 논리 그리드. 유일성 = 전파 + 분기 전수 탐색. 등급 = 사람 기법 풀이기의 가장 어려운 기법 + 판 크기.
 *   R1: 5명×4항목, 순서 단서 없음, 직접 단서·소거만으로 풀림
 *   R2: 5명×4항목, 순서 단서 없음, 간접 단서(연결: 사람이 안 나오는 단서·'이거나')가 꼭 필요, 경우 나누기 불필요
 *   R3: 6명×4항목, 순서·이웃·차이 단서 1개 이상, 연결까지로 풀림 (경우 나누기 불필요)
 *   R4: 6명×5항목, 모든 단서가 필수(하나라도 빼면 해가 둘 이상), 연결 또는 경우 나누기 필요
 */
import { josa } from '../../../core/korean';
import type { GradeResult, Grader, Hint, HintProvider, PlayModel, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../common/def';
import { catDef, isOrderClue } from './cats';
import { clueBroken, countSolutions, initGrid, isSolved, low, run, satisfies, TECH_RANK, type Grid, type Tech, type TraceStep } from './logic';
import type { LogicGridMove, LogicGridPuzzle, LogicGridSolution, LogicGridState } from './types';

const dims = (p: LogicGridPuzzle) => ({ n: p.cats[0].values.length, K: p.cats.length });

const validator: Validator<LogicGridPuzzle, LogicGridSolution> = {
  countSolutions: (p, limit) => countSolutions(p, limit),
  isSolution: (p, s) => {
    const { n, K } = dims(p);
    if (!Array.isArray(s) || s.length !== n || s.some((r) => !Array.isArray(r) || r.length !== K - 1)) return false;
    return satisfies(p, s.map((r, i) => [i, ...r]));
  },
};

/** 모든 단서가 필수인가 (하나라도 빼면 해가 둘 이상) */
export function allCluesNeeded(p: LogicGridPuzzle): boolean {
  return p.clues.every((_, j) => countSolutions({ ...p, clues: p.clues.filter((__, x) => x !== j) }, 2) >= 2);
}

export function gradeLogicGrid(p: LogicGridPuzzle): GradeResult | null {
  const { n, K } = dims(p);
  const r = run(p, initGrid(p), { maxTech: 'case', trace: true });
  if (r.contra || !isSolved(r.g)) return null;
  const counts: Record<string, number> = {};
  let hardest: Tech = 'direct';
  for (const s of r.steps) {
    counts[s.tech] = (counts[s.tech] ?? 0) + 1;
    if (TECH_RANK[s.tech] > TECH_RANK[hardest]) hardest = s.tech;
  }
  const order = p.clues.some(isOrderClue);
  const h = TECH_RANK[hardest];
  let tier: Round | null = null;
  if (n === 5 && K === 4 && !order && h <= 1) tier = 1;
  else if (n === 5 && K === 4 && !order && hardest === 'link') tier = 2;
  else if (n === 6 && K === 4 && order && hardest === 'link') tier = 3;
  else if (n === 6 && K === 5 && h >= 2 && allCluesNeeded(p)) tier = 4;
  if (!tier) return null;
  const score = p.clues.length + (counts.elim ?? 0) * 0.3 + (counts.link ?? 0) * 0.6 + (counts.case ?? 0) * 6;
  return { tier, hardest, techniqueCounts: counts, score: Math.round(score * 10) / 10 };
}

const grader: Grader<LogicGridPuzzle> = { grade: gradeLogicGrid };

const model: PlayModel<LogicGridPuzzle, LogicGridSolution, LogicGridState, LogicGridMove> = {
  init: (rec) => {
    const { n, K } = dims(rec.puzzle);
    return { cells: new Array(n * (K - 1)).fill(-1), struck: [] };
  },
  apply: (st, m, rec) => {
    if (m.t === 'set') {
      const n = rec.puzzle.cats[0].values.length;
      if (st.cells[m.cell] === undefined || st.cells[m.cell] === m.v || m.v < -1 || m.v >= n) return st;
      const cells = st.cells.slice();
      cells[m.cell] = m.v;
      return { ...st, cells };
    }
    if (m.t === 'strike') {
      if (m.k < 0 || m.k >= rec.puzzle.clues.length) return st;
      const struck = st.struck.includes(m.k) ? st.struck.filter((x) => x !== m.k) : [...st.struck, m.k].sort((a, b) => a - b);
      return { ...st, struck };
    }
    return st;
  },
  check: (rec, st) => {
    const W = rec.puzzle.cats.length - 1;
    const complete = st.cells.every((v) => v >= 0);
    return { complete, correct: complete && st.cells.every((v, x) => v === rec.solution[Math.floor(x / W)][x % W]) };
  },
  solved: (rec) => ({ cells: rec.solution.flat(), struck: [] }),
};

// ── 힌트 ─────────────────────────────────────────
const head = (p: LogicGridPuzzle, c: number) => catDef(p.cats[c].id).head;
const nameOf = (p: LogicGridPuzzle, i: number) => p.cats[0].values[i];
const valOf = (p: LogicGridPuzzle, c: number, v: number) => p.cats[c].values[v];
/** "민준의 직업은 교사예요" */
const fact = (p: LogicGridPuzzle, i: number, c: number, v: number) =>
  `${nameOf(p, i)}의 ${josa(head(p, c), '은', '는')} ${josa(valOf(p, c, v), '이에요', '예요')}`;
const clueList = (xs: number[]) => xs.map((x) => x + 1).join(', ');

function gridFromCells(p: LogicGridPuzzle, cells: number[]): Grid {
  const g = initGrid(p);
  const W = g.k - 1;
  cells.forEach((v, x) => {
    if (v >= 0) g.d[Math.floor(x / W) * g.k + (x % W) + 1] = 1 << v;
  });
  return g;
}

function reason(p: LogicGridPuzzle, last: TraceStep, i: number, c: number, v: number, before: number[]): string {
  const pre = before.length ? `단서 ${clueList(before)}번으로 후보를 줄이고 나면, ` : '';
  switch (last.tech) {
    case 'direct': return `단서 ${last.clue + 1}번에서 바로 알 수 있어요: ${fact(p, i, c, v)}.`;
    case 'elim': {
      const e = last.elim!;
      if (e.kind === 'hidden' && e.i === i && e.c === c) {
        return `${pre}${josa(valOf(p, c, v), '이', '가')} 될 수 있는 사람이 ${nameOf(p, i)}뿐이에요. 그러니 ${fact(p, i, c, v)}.`;
      }
      return `${pre}${nameOf(p, i)}에게 남은 ${head(p, c)} 후보가 ${valOf(p, c, v)}뿐이에요. 그러니 ${fact(p, i, c, v)}.`;
    }
    case 'link': return `${pre}단서 ${last.clue + 1}번을 지금까지 알아낸 것과 맞춰 보면 다른 값은 들어갈 수 없어요. 그러니 ${fact(p, i, c, v)}.`;
    case 'case': {
      const a = last.assume!;
      const contra = a.contraClue >= 0 ? `단서 ${a.contraClue + 1}번과` : '다른 칸과';
      return `${pre}${nameOf(p, a.i)}의 ${josa(head(p, a.c), '이', '가')} ${josa(valOf(p, a.c, a.v), '이라고', '라고')} 가정하면 ${contra} 모순이 생겨요. 그 후보를 지우면 ${fact(p, i, c, v)}.`;
    }
  }
}

const hints: HintProvider<LogicGridPuzzle, LogicGridSolution, LogicGridState, LogicGridMove> = {
  next(rec, st): Hint<LogicGridMove> | null {
    const p = rec.puzzle;
    const { K } = dims(p);
    const W = K - 1;
    const sol = rec.solution;
    const wrong = st.cells.map((v, x) => (v >= 0 && v !== sol[Math.floor(x / W)][x % W] ? x : -1)).filter((x) => x >= 0);
    if (wrong.length) {
      const x = wrong[0];
      const i = Math.floor(x / W), c = (x % W) + 1;
      const v = st.cells[x];
      const dup = st.cells.some((w, y) => y !== x && y % W === x % W && w === v);
      const g = gridFromCells(p, st.cells);
      const broken = p.clues.findIndex((_, ci) => clueBroken(p, g, ci));
      const why = dup ? ' 같은 값을 두 사람에게 넣었어요.' : broken >= 0 ? ` 지금 표는 단서 ${broken + 1}번과 맞지 않아요.` : '';
      return {
        kind: 'mistake',
        level1: { text: '표에 틀린 칸이 있어요.', mark: {} },
        level2: { text: `${nameOf(p, i)}의 ${head(p, c)} 칸을 다시 보세요.${why}`, mark: { cells: [x], units: broken >= 0 && !dup ? [`c${broken}`] : [] } },
        level3: {
          text: `${nameOf(p, i)}의 ${josa(head(p, c), '은', '는')} ${josa(valOf(p, c, v), '이', '가')} 아니에요. 이 칸을 비우고 다시 생각해 보세요.`,
          mark: { cells: [x] },
          apply: { t: 'set', cell: x, v: -1 },
        },
      };
    }
    if (st.cells.every((v) => v >= 0)) return null;
    const empty = (i: number, c: number) => st.cells[i * W + c - 1] < 0;
    const r = run(p, gridFromCells(p, st.cells), { maxTech: 'case', trace: true, stopWhenFixed: empty });
    const last = r.steps[r.steps.length - 1];
    const target = last?.fixed.find(([i, c]) => empty(i, c));
    if (!last || !target || r.contra) {
      const x = st.cells.findIndex((v) => v < 0);
      const i = Math.floor(x / W), c = (x % W) + 1, v = sol[i][c - 1];
      return {
        kind: 'deduction',
        level1: { text: `${nameOf(p, i)}의 ${head(p, c)} 칸을 보세요.`, mark: { cells: [x] } },
        level2: { text: '단서를 하나씩 다시 읽으며 이 칸에 들어갈 수 없는 값을 지워 보세요.', mark: { cells: [x] } },
        level3: { text: `${fact(p, i, c, v)}.`, mark: { cells: [x] }, apply: { t: 'set', cell: x, v } },
      };
    }
    const [i, c] = target;
    const v = low(r.g.d[i * K + c]);
    const x = i * W + c - 1;
    const used = [...new Set(r.steps.map((s) => s.clue).filter((ci) => ci >= 0))];
    const before = [...new Set(r.steps.slice(0, -1).map((s) => s.clue).filter((ci) => ci >= 0 && ci !== last.clue))];
    const units = used.map((ci) => `c${ci}`);
    const l2 =
      last.tech === 'direct' ? `단서 ${last.clue + 1}번이 바로 알려 줘요.`
      : last.tech === 'elim' ? `소거: 한 사람에게 값은 하나, 한 값은 한 사람에게만 들어가요.${before.length ? ` 단서 ${clueList(before)}번으로 후보를 먼저 줄여 보세요.` : ''} 남은 후보를 세어 보세요.`
      : last.tech === 'link' ? `연결: 단서 ${last.clue + 1}번을 지금까지 알아낸 칸과 이어 보세요.${before.length ? ` (단서 ${clueList(before)}번도 함께)` : ''}`
      : `경우 나누기: ${nameOf(p, last.assume!.i)}의 ${josa(head(p, last.assume!.c), '이', '가')} ${josa(valOf(p, last.assume!.c, last.assume!.v), '이라고', '라고')} 가정해 보세요.`;
    return {
      kind: 'deduction',
      level1: { text: `${nameOf(p, i)}의 ${head(p, c)} 칸을 보세요.`, mark: { cells: [x] } },
      level2: { text: l2, techniqueId: `lg-${last.tech}`, mark: { cells: [x], units } },
      level3: { text: reason(p, last, i, c, v, before), mark: { cells: [x], units }, apply: { t: 'set', cell: x, v } },
    };
  },
};

export const def: BrainDef = {
  type: 'logicgrid',
  nameKo: '논리 그리드',
  rulesKo: [
    '사람마다 각 항목(직업, 좋아하는 것 등)의 값이 하나씩 정해져 있고, 같은 항목에서 두 사람의 값이 겹치지 않아요.',
    '단서를 모두 만족하도록 표를 채우세요. 칸을 누르고 아래에서 값을 고르면 돼요. 답은 하나뿐이에요.',
    '‘A이거나 B’ 단서는 둘 중 정확히 하나만 맞다는 뜻이에요.',
    '단서를 누르면 ‘다 쓴 단서’로 줄이 그어져요. 다시 누르면 돌아와요.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
