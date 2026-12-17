/** 확률·수학 문제 생성 (Node 전용): 라운드의 템플릿을 고르게 돌려 가며 매개변수를 뽑는다. */
import { fracToString } from '../../../core/fraction';
import type { Maker } from '../../../core/types';
import { TEMPLATES } from './templates';
import type { ProbPuzzle } from './types';

/** 한 라운드 풀에서 템플릿 하나가 차지할 수 있는 최대 개수 (다양성) */
const MAX_PER_TEMPLATE = 3;

export const make: Maker = (round, rng, existing) => {
  const list = TEMPLATES.filter((t) => t.tier === round);
  const used = existing.map((r) => r.puzzle as ProbPuzzle);
  const count = (id: string) => used.filter((p) => p.tid === id).length;
  const min = Math.min(...list.map((t) => count(t.id)));
  const cands = list.filter((t) => count(t.id) === min && count(t.id) < MAX_PER_TEMPLATE);
  if (!cands.length) return null;
  const t = rng.pick(cands);
  const params = t.sample(rng);
  if (!params) return null;
  const key = JSON.stringify(params);
  if (used.some((p) => p.tid === t.id && JSON.stringify(p.params) === key)) return null;
  const c = t.compute(params);
  if (!c) return null;
  if (t.form === 'int' && c.value.d !== 1) return null;
  const r = t.render(params, c, rng);
  const puzzle: ProbPuzzle = { tid: t.id, params, text: r.text, form: t.form, hints: r.hints };
  if (t.unit) puzzle.unit = t.unit;
  if (r.figure) puzzle.figure = r.figure;
  return {
    puzzle,
    solution: fracToString(c.value),
    grade: { tier: t.tier, hardest: t.id, techniqueCounts: {}, score: 0 },
    meta: { source: 'generated', note: t.id },
    explanation: r.explanation,
  };
};
