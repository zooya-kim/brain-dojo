/**
 * 슬리더링크: 점과 점 사이 변을 이어 하나의 닫힌 고리를 만든다. 칸의 숫자 = 그 칸의 네 변 중 고리가 지나가는 변의 수.
 *
 * 등급 (사람 기법 솔버가 꼭 필요로 한 가장 어려운 단계):
 *   R1 5×5   P1만   (0 주변, 숫자 완성, 꼭짓점 규칙, 모서리 1·2·3 패턴, 3-3)
 *   R2 7×7   P2 필요 (꼭짓점으로 들어오는/나가는 선, 작은 고리 방지)
 *   R3 10×10 P3 필요 (안/밖 색칠, 바깥 홀짝, 색칠과 숫자)
 *   R4 12×12 P4 필요 (가정과 모순, 깊이 1)
 */
import { hasBatchim, josa, josaD } from '../../../core/korean';
import type { CheckResult, GradeResult, Grader, Hint, HintMark, HintProvider, PlayModel, PuzzleRecord, Round, Validator } from '../../../core/types';
import type { BrainDef } from '../../brain/common/def';
import { cellName, dotName, edgeName, geoOf, parseClues, type Geo } from './geo';
import { countSolutionsP, type Fail, isClosed, nextStep, solveHuman, type Step, TECH, type TechId } from './solver';
import type { EdgeMark, SlitherMove, SlitherPuzzle, SlitherSolution, SlitherState } from './types';

export const SIZES: Record<Round, [number, number]> = { 1: [5, 5], 2: [7, 7], 3: [10, 10], 4: [12, 12] };
const WEIGHT = { 1: 1, 2: 4, 3: 10, 4: 25 } as const;

const wellFormed = (p: SlitherPuzzle) =>
  !!p && Number.isInteger(p.w) && Number.isInteger(p.h) && p.w >= 2 && p.h >= 2 && p.w <= 20 && p.h <= 20 &&
  typeof p.clues === 'string' && p.clues.length === p.w * p.h && /^[.0-3]*$/.test(p.clues);

export function gradeSlither(p: SlitherPuzzle): GradeResult | null {
  if (!wellFormed(p)) return null;
  const r = solveHuman(p, 4);
  if (!r.solved || r.maxLevel < 1) return null;
  const tier = r.maxLevel as Round;
  let hardest: TechId | null = null;
  for (const id of Object.keys(TECH) as TechId[]) {
    if (TECH[id].level !== tier || !r.counts[id]) continue;
    if (!hardest || r.counts[id]! > r.counts[hardest]!) hardest = id;
  }
  let score = 0;
  for (const [id, n] of Object.entries(r.counts) as [TechId, number][]) score += WEIGHT[TECH[id].level] * n;
  const blanks = Array.from(p.clues).filter((c) => c === '.').length;
  return { tier, hardest: hardest!, techniqueCounts: r.counts as Record<string, number>, score: score * 10 + blanks };
}

export function explain(g: GradeResult): string {
  const parts = (Object.entries(g.techniqueCounts) as [TechId, number][])
    .sort((a, b) => TECH[b[0]].level - TECH[a[0]].level || b[1] - a[1])
    .map(([id, n]) => `${TECH[id].name} ${n}번`);
  return `풀이에 쓴 기법: ${parts.join(', ')}. 가장 어려운 고비는 '${TECH[g.hardest as TechId].name}'${hasBatchim(TECH[g.hardest as TechId].name) ? '이었어요' : '였어요'}.`;
}

const validator: Validator<SlitherPuzzle, SlitherSolution> = {
  countSolutions: (p, limit) => (wellFormed(p) ? countSolutionsP(p, limit) : 0),
  isSolution: (p, s) => {
    if (!wellFormed(p)) return false;
    const g = geoOf(p.w, p.h);
    if (typeof s !== 'string' || s.length !== g.ne || !/^[01]*$/.test(s)) return false;
    const ed = Int8Array.from(s, (ch) => (ch === '1' ? 1 : 2));
    if (!isClosed(g, ed)) return false;
    const clues = parseClues(p);
    return clues.every((n, x) => n < 0 || g.cellEdges[x].filter((e) => ed[e] === 1).length === n);
  },
};

const grader: Grader<SlitherPuzzle> = { grade: gradeSlither };

const model: PlayModel<SlitherPuzzle, SlitherSolution, SlitherState, SlitherMove> = {
  init: (rec) => ({ e: new Array(geoOf(rec.puzzle.w, rec.puzzle.h).ne).fill(0) }),
  apply: (st, m) => {
    if (!m || m.t !== 'set' || !Array.isArray(m.items)) return st;
    let next: EdgeMark[] | null = null;
    for (const it of m.items) {
      if (!it || !Number.isInteger(it.e) || it.e < 0 || it.e >= st.e.length || ![0, 1, 2].includes(it.v)) return st;
      if ((next ?? st.e)[it.e] === it.v) continue;
      next ??= st.e.slice();
      next[it.e] = it.v;
    }
    return next ? { e: next } : st;
  },
  check: (rec, st): CheckResult => {
    const g = geoOf(rec.puzzle.w, rec.puzzle.h);
    const ed = Int8Array.from(st.e, (v) => (v === 1 ? 1 : 0));
    const correct = st.e.every((v, i) => (v === 1) === (rec.solution[i] === '1'));
    return { complete: correct || isClosed(g, ed), correct };
  },
  solved: (rec) => ({ e: Array.from(rec.solution, (ch) => (ch === '1' ? 1 : 0)) as EdgeMark[] }),
};

// ── 힌트 ─────────────────────────────────────

const dotUnit = (d: number) => `d${d}`;
const isWas = (v: 1 | 2) => (v === 1 ? '선이에요' : '×예요');

function setsText(g: Geo, sets: [number, 1 | 2][], ref?: number): string {
  const lines = sets.filter(([, v]) => v === 1).map(([e]) => edgeName(g, e, ref));
  const crosses = sets.filter(([, v]) => v === 2).map(([e]) => edgeName(g, e, ref));
  const out: string[] = [];
  if (lines.length) out.push(`${lines.join(', ')}에 선을 그어요`);
  if (crosses.length) out.push(`${crosses.join(', ')}에 ×를 표시해요`);
  return out.join('. ') + '.';
}

function failText(g: Geo, clues: number[], f: Fail): string {
  if (f.kind === 'clue') return `${cellName(g, f.cell)} 칸의 숫자 ${josaD(clues[f.cell], '을', '를')} 맞출 수 없게 돼요`;
  if (f.kind === 'dot') return `${dotName(g, f.dot)}에서 선이 끊기거나 세 갈래로 갈라져요`;
  if (f.kind === 'color') return '칸들의 안/밖이 서로 맞지 않게 돼요';
  return '고리가 하나로 이어지지 않아요(작은 고리가 먼저 닫히거나 숫자가 맞지 않아요)';
}

const CORNER = ['왼쪽 위', '오른쪽 위', '왼쪽 아래', '오른쪽 아래'];

function describe(p: SlitherPuzzle, step: Step): Hint<SlitherMove> {
  const g = geoOf(p.w, p.h);
  const clues = parseClues(p);
  const x = step.cells[0];
  const n = step.clue ?? (x !== undefined ? clues[x] : -1);
  const cn = x !== undefined ? cellName(g, x) : '';
  const nW = (j1: string, j2: string) => josaD(n, j1, j2);
  const d0 = step.dots[0];
  const dn = d0 !== undefined ? dotName(g, d0, x) : '';
  const apply: SlitherMove = { t: 'set', items: step.sets.map(([e, v]) => ({ e, v })) };
  const mark1: HintMark = { cells: step.cells, units: step.dots.map(dotUnit) };
  const mark2: HintMark = { ...mark1, pattern: step.edges };
  const mark3: HintMark = { ...mark2, place: step.sets.map(([e, v]) => ({ cell: e, value: v })) };
  const name = TECH[step.tech].name;
  let l1 = '';
  let l2 = '';
  let l3 = '';
  const result = setsText(g, step.sets, x);
  const corner = step.corner !== undefined ? CORNER[step.corner] : '';
  switch (step.tech) {
    case 'sl-zero':
      l1 = `${cn} 칸의 0을 보세요.`;
      l2 = `${name}: 0이 적힌 칸의 네 변으로는 고리가 지나가지 않아요.`;
      l3 = `${cn} 칸은 0이므로 네 변이 모두 ×예요. ${result}`;
      break;
    case 'sl-clue-done':
      l1 = `${cn} 칸의 ${nW('을', '를')} 보세요.`;
      l2 = `${name}: 숫자만큼 선이 이미 그어진 칸의 나머지 변은 선이 아니에요.`;
      l3 = `${cn} 칸은 ${n}인데 이미 선이 ${n}개 있어요. ${result}`;
      break;
    case 'sl-clue-fill':
      l1 = `${cn} 칸의 ${nW('을', '를')} 보세요.`;
      l2 = `${name}: ×가 아닌 변이 숫자만큼만 남았으면 남은 변은 모두 선이에요.`;
      l3 = `${cn} 칸은 ${n}인데 ×가 아닌 변이 딱 ${n}개예요. ${result}`;
      break;
    case 'sl-dot-full':
      l1 = `${josa(dn, '을', '를')} 보세요.`;
      l2 = `${name}: 고리는 한 꼭짓점을 한 번만 지나가요. 선이 두 개 닿은 꼭짓점의 다른 변은 모두 ×예요.`;
      l3 = `${dn}에는 이미 선이 두 개 닿아 있어요. ${result}`;
      break;
    case 'sl-dot-dead':
      l1 = `${josa(dn, '을', '를')} 보세요.`;
      l2 = `${name}: 꼭짓점에 닿는 선은 0개 아니면 2개예요. 갈 수 있는 변이 하나뿐인 꼭짓점으로는 선이 들어올 수 없어요.`;
      l3 = `${dn}에서 ×가 아닌 변이 하나뿐이라, 선이 들어오면 나갈 곳이 없어요. ${result}`;
      break;
    case 'sl-dot-extend':
      l1 = `${josa(dn, '을', '를')} 보세요.`;
      l2 = `${name}: 선이 하나 닿은 꼭짓점에서는 선이 반드시 한 변으로 더 이어져요.`;
      l3 = `${dn}에 선이 하나 닿아 있고, 이어 갈 수 있는 변이 하나뿐이에요. ${result}`;
      break;
    case 'sl-corner':
      l1 = `${cn} 칸의 ${nW('과', '와')} ${corner} 꼭짓점을 보세요.`;
      l2 = `${name}: 칸 바깥으로 나가는 두 변이 모두 막힌(× 또는 판 끝) 꼭짓점에서는, 그 꼭짓점에 닿는 칸의 두 변이 함께 선이거나 함께 ×예요.`;
      if (n === 1) l3 = `${cn} 칸의 ${corner} 꼭짓점은 바깥이 막혀 있어 두 변이 함께 선이거나 함께 ×인데, 1은 선이 하나뿐이니 둘 다 ×예요. ${result}`;
      else if (n === 3) l3 = `${cn} 칸의 ${corner} 꼭짓점은 바깥이 막혀 있어 두 변이 함께 선이거나 함께 ×인데, 3은 ×가 하나뿐이니 둘 다 선이에요. ${result}`;
      else l3 = `${cn} 칸의 ${corner} 꼭짓점은 바깥이 막혀 있어, 2의 선은 이 꼭짓점의 두 변이거나 맞은편 두 변이에요. 어느 쪽이든 옆 두 꼭짓점에는 칸에서 선이 하나씩 닿으므로, 거기서 바깥으로도 선이 정확히 하나씩 나가야 해요. ${result}`;
      break;
    case 'sl-33': {
      const y = step.cells[1];
      const diag = Math.floor(x / g.w) !== Math.floor(y / g.w) && x % g.w !== y % g.w;
      l1 = `${cn} 칸과 ${cellName(g, y)} 칸의 3 두 개를 보세요.`;
      l2 = `${name}: 나란히 붙은 3-3은 사이 변과 양쪽 끝 변이 선이고, 사이 변의 연장선은 ×예요. 대각선으로 붙은 3-3은 바깥쪽 모서리의 두 변씩이 선이에요.`;
      l3 = diag
        ? `두 3이 대각선으로 붙어 있으면 맞닿은 꼭짓점을 고리가 한 번에 다 지나갈 수 없어서, 바깥쪽 모서리 변들이 선이 돼요. ${result}`
        : `두 3 사이 변이 선이 아니면 두 칸이 각각 세 변을 쓰다 맞닿은 꼭짓점에 선이 너무 많이 모여요. 그래서 사이 변과 양쪽 끝 변은 선, 사이 변의 연장선은 ×예요. ${result}`;
      break;
    }
    case 'sl-corner-in':
      l1 = `${cn} 칸의 ${nW('과', '와')} ${corner} 꼭짓점으로 들어오는 선을 보세요.`;
      l2 = `${name}: 바깥에서 선이 칸의 꼭짓점에 닿으면, 그 선은 칸의 두 변 중 하나로만 이어질 수 있어요(둘 다면 꼭짓점에 선이 셋).`;
      if (n === 3) l3 = `${cn} 칸의 ${corner} 꼭짓점에 선이 들어와서 이 꼭짓점의 두 변은 많아야 하나만 선이에요. 3을 채우려면 반대쪽 두 변이 모두 선이어야 해요. ${result}`;
      else if (n === 1) l3 = `${cn} 칸의 ${corner} 꼭짓점에 들어온 선은 다른 바깥 변이 막혀 있어 이 칸의 두 변 중 하나로 이어져요. 1의 선은 그 하나뿐이니 반대쪽 두 변은 ×예요. ${result}`;
      else l3 = `${cn} 칸의 ${corner} 꼭짓점에 들어온 선이 칸의 두 변 중 정확히 하나로 이어지므로, 2의 나머지 선 하나는 반대쪽 두 변 중 하나예요. 그래서 맞은편 꼭짓점에서도 선이 바깥으로 정확히 하나 나가요. ${result}`;
      break;
    case 'sl-corner-out':
      l1 = `${cn} 칸의 ${nW('과', '와')} ${corner} 꼭짓점을 보세요.`;
      l2 = `${name}: 칸의 숫자로 보아 한 꼭짓점의 두 변 중 정확히 하나가 선이라면, 그 꼭짓점에서 바깥으로도 선이 정확히 하나 나가요.`;
      l3 = `${cn} 칸은 ${n}이고 ${corner} 꼭짓점 반대쪽 두 변이 이미 정해져서, 이 꼭짓점의 두 변 중 정확히 하나만 선이에요. 그 선은 꼭짓점을 지나 바깥으로 이어져야 해요. ${result}`;
      break;
    case 'sl-loop': {
      const [a, b] = step.dots;
      const [e, v] = step.sets[0];
      l1 = `한 선의 두 끝(${dotName(g, a)}, ${dotName(g, b)})을 보세요.`;
      l2 = `${name}: 고리는 하나뿐이에요. 한 선의 두 끝을 이으면 고리가 닫히므로, 다른 선이나 덜 채운 숫자가 남아 있으면 이을 수 없어요.`;
      l3 = v === 2
        ? `두 끝 사이의 ${josa(edgeName(g, e), '을', '를')} 이으면 고리가 일찍 닫혀 버려요. 아직 다른 선이나 채울 숫자가 남아 있으니 이 변은 ×예요.`
        : `두 끝 사이의 ${josa(edgeName(g, e), '을', '를')} 이으면 모든 숫자가 맞는 고리 하나가 완성돼요.`;
      break;
    }
    case 'sl-inout':
    case 'sl-parity': {
      const chain = step.chain ?? [];
      const nm = (c: number) => (c < 0 ? '판 바깥' : `${cellName(g, c)} 칸`);
      const a = chain[0];
      const b = chain[chain.length - 1];
      const [e, v] = step.sets[0];
      const k = step.crossings ?? 0;
      const via = step.tech === 'sl-parity' && a >= 0 && b >= 0 ? ' 판 바깥을 거쳐' : '';
      l1 = step.tech === 'sl-parity' && !via
        ? `판 바깥에서 ${nm(a < 0 ? b : a)}까지 이미 정해진 변들을 따라가 보세요.`
        : step.tech === 'sl-parity'
        ? `${nm(a)}과 ${josa(nm(b), '을', '를')} 판 바깥을 거쳐 이미 정해진 변들로 이어 보세요.`
        : `${nm(a)}과 ${nm(b)} 사이를 이미 정해진 변들로 따라가 보세요.`;
      l2 = step.tech === 'sl-parity'
        ? `${name}: 판 바깥은 고리 밖이에요. 바깥에서 출발해 선을 건널 때마다 안↔밖이 바뀌고 ×를 건너면 그대로이므로, 건넌 선이 홀수면 안, 짝수면 밖이에요.`
        : `${name}: 칸마다 고리 안/밖을 칠한다고 생각하세요. 선을 건너면 안↔밖이 바뀌고, ×를 건너면 그대로예요.`;
      l3 = `${nm(a)}에서${via} ${nm(b)}까지 정해진 변만 건너 가면 선을 ${k}번 건너요(${k % 2 ? '홀수' : '짝수'}). 그래서 둘은 ${k % 2 ? '서로 다른 쪽' : '같은 쪽'}이고, 사이의 ${josa(edgeName(g, e), '은', '는')} ${isWas(v)}.`;
      break;
    }
    case 'sl-inout-clue':
      l1 = `${cn} 칸의 ${nW('과', '와')} 이웃 칸들의 안/밖을 보세요.`;
      l2 = `${name}: 숫자는 그 칸과 안/밖이 다른 이웃의 수예요. 이웃끼리 같은 편/다른 편인지 이미 정해져 있으면 가능한 경우가 줄어요.`;
      l3 = `${cn} 칸의 ${nW('을', '를')} 이웃들 사이의 안/밖 관계와 맞춰 보면 가능한 경우가 모두 같은 결과를 줘요. ${result}`;
      break;
    case 'sl-assume': {
      const { e, v, fail } = step.assume!;
      const en = edgeName(g, e);
      l1 = `${en} 근처를 보세요.`;
      l2 = `${name}: 이 변에 선이 ${v === 1 ? '있다고' : '없다고'} 가정하고 지금까지의 규칙으로 따라가 보면 모순이 생겨요.`;
      l3 = `${en}에 선이 ${v === 1 ? '있다고' : '없다고'} 가정하고 따라가 보면 ${failText(g, clues, fail)}. 그래서 이 변은 ${isWas(v === 1 ? 2 : 1)}.`;
      mark1.pattern = [e];
      mark2.pattern = [e];
      break;
    }
  }
  return {
    kind: 'deduction',
    level1: { text: l1, mark: mark1 },
    level2: { text: l2, techniqueId: step.tech, mark: mark2 },
    level3: { text: l3, mark: mark3, apply },
  };
}

function mistake(rec: PuzzleRecord<SlitherPuzzle, SlitherSolution>, st: SlitherState): Hint<SlitherMove> | null {
  const g = geoOf(rec.puzzle.w, rec.puzzle.h);
  const sol = rec.solution;
  const wrongLine = st.e.findIndex((v, i) => v === 1 && sol[i] !== '1');
  const wrongX = st.e.findIndex((v, i) => v === 2 && sol[i] === '1');
  const e = wrongLine >= 0 ? wrongLine : wrongX;
  if (e < 0) return null;
  const isLine = e === wrongLine;
  const cells = g.edgeCells[e].filter((c) => c >= 0);
  const row = Math.floor(cells[0] / g.w) + 1;
  const en = edgeName(g, e);
  return {
    kind: 'mistake',
    level1: {
      text: isLine ? `정답과 다른 선이 있어요. ${row}행 근처를 확인해 보세요.` : `× 표시 중에 실제로는 고리가 지나가는 변이 있어요. ${row}행 근처를 확인해 보세요.`,
      mark: { cells: Array.from({ length: g.w }, (_, c) => (row - 1) * g.w + c) },
    },
    level2: { text: isLine ? `${en}의 선은 정답 고리에 없어요.` : `${en}에는 고리가 지나가요.`, mark: { cells, pattern: [e] } },
    level3: { text: isLine ? `${en}의 선을 지워요.` : `${en}의 ×를 지워요.`, mark: { cells, pattern: [e] }, apply: { t: 'set', items: [{ e, v: 0 }] } },
  };
}

const hints: HintProvider<SlitherPuzzle, SlitherSolution, SlitherState, SlitherMove> = {
  next: (rec, st) => {
    const m = mistake(rec, st);
    if (m) return m;
    const ed = Int8Array.from(st.e);
    const step = nextStep(rec.puzzle, ed, 4);
    return step ? describe(rec.puzzle, step) : null;
  },
};

export const def: BrainDef = {
  type: 'slitherlink',
  nameKo: '슬리더링크',
  rulesKo: [
    '점과 점 사이의 변을 이어 끊기거나 갈라지지 않는 하나의 닫힌 고리를 만듭니다.',
    '칸의 숫자는 그 칸의 네 변 중 고리가 지나가는 변의 개수예요. 숫자가 없는 칸은 몇 개든 괜찮아요.',
    '변을 누를 때마다 선 → × → 빈 변으로 바뀝니다. ×는 "여기는 선이 아님" 메모로, 채점에 들어가지 않아요.',
    '점을 따라 끌면 선을 이어 그을 수 있고, PC에서는 오른쪽 클릭으로 ×를 바로 표시합니다.',
  ],
  validator,
  grader,
  model,
  hints,
  autoCheck: true,
};
