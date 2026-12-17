import type { GradeResult, Grader, Round } from '../../../core/types';
import { type Geo, geometryOf, parseGrid } from '../grid';
import type { SudokuPuzzle } from '../validator';
import { applyStep, createState, type LState, nextStep, type Step, TECH_ORDER, TECH_TIER, type TechId } from './techniques';

export interface Snapshot {
  values: number[];
  cands: number[];
  step: Step;
}

export interface SolveTrace {
  solved: boolean;
  steps: Step[];
  /** 기법별 첫 사용 직전의 판 (기법 도감 예시용) */
  firstUse: Partial<Record<TechId, Snapshot>>;
}

export function logicSolve(values: number[], opts: { snapshots?: boolean; maxSteps?: number; geo?: Geo } = {}): SolveTrace {
  const s: LState = createState(values, opts.geo);
  const steps: Step[] = [];
  const firstUse: SolveTrace['firstUse'] = {};
  const max = opts.maxSteps ?? 2000;
  while (steps.length < max) {
    if (s.values.every((v) => v)) return { solved: true, steps, firstUse };
    const step = nextStep(s);
    if (!step) break;
    if (opts.snapshots && !firstUse[step.tech]) {
      firstUse[step.tech] = { values: s.values.slice(), cands: s.cands.slice(), step };
    }
    applyStep(s, step);
    steps.push(step);
  }
  return { solved: s.values.every((v) => v), steps, firstUse };
}

export function gradeFromTrace(trace: SolveTrace): GradeResult | null {
  if (!trace.solved) return null;
  const counts: Record<string, number> = {};
  let hardest: TechId = 'full-house';
  for (const st of trace.steps) {
    counts[st.tech] = (counts[st.tech] ?? 0) + 1;
    const a = TECH_TIER[st.tech], b = TECH_TIER[hardest];
    if (a > b || (a === b && TECH_ORDER[st.tech] > TECH_ORDER[hardest])) hardest = st.tech;
  }
  const tier = TECH_TIER[hardest] as Round;
  const atTier = trace.steps.filter((st) => TECH_TIER[st.tech] === tier).length;
  const nonSingle = trace.steps.filter((st) => TECH_TIER[st.tech] >= 2).length;
  return { tier, hardest, techniqueCounts: counts, score: tier * 1000 + atTier * 20 + nonSingle };
}

const CAGE_TECHS: TechId[] = ['cage-combo', 'innie-outie'];
/** 클래식 T3·T4 기법 (킬러 R4 판정용) */
export const isClassicHard = (t: string) => !CAGE_TECHS.includes(t as TechId) && (TECH_TIER[t as TechId] ?? 0) >= 3;

/**
 * 킬러 등급 (difficulty.md A. 변형): 케이지 기법(T3)만 필요하면 R3,
 * 그 위에 클래식 T3~T4 기법(트리플·X-윙·소드피시·XY-윙·리모트 페어·X-체인)까지 필요하면 R4.
 */
export function killerGrade(trace: SolveTrace): GradeResult | null {
  const g = gradeFromTrace(trace);
  if (!g) return null;
  const hard = trace.steps.filter((st) => isClassicHard(st.tech));
  if (!hard.length) return g;
  const nonSingle = trace.steps.filter((st) => TECH_TIER[st.tech] >= 2).length;
  return { ...g, tier: 4, score: 4000 + hard.length * 20 + nonSingle };
}

export const sudokuGrader: Grader<SudokuPuzzle> = {
  grade: (p) => {
    const trace = logicSolve(parseGrid(p.grid), { geo: geometryOf(p) });
    return p.variant === 'killer' ? killerGrade(trace) : gradeFromTrace(trace);
  },
};
