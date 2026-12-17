/**
 * 3×3 행렬 추리: 속성(모양·개수·칠·크기)마다 가로줄 규칙을 1·2행(과 3행의 보이는 두 칸)에서 찾아
 * 빈칸의 속성을 예측한다. 규칙: 줄 안에서 같음(const) / 한 칸씩 일정하게 변함(prog) / 줄마다 세 값이 한 번씩(perm).
 */
import { josa } from '../../../core/korean';
import type { Cell } from './types';

export const ATTRS = ['shape', 'count', 'fill', 'size'] as const;
export type Attr = (typeof ATTRS)[number];
export const RANGE: Record<Attr, [number, number]> = { shape: [0, 4], count: [1, 5], fill: [0, 2], size: [0, 2] };
export const ATTR_KO: Record<Attr, string> = { shape: '모양', count: '개수', fill: '칠하기', size: '크기' };
export const SHAPE_KO = ['원', '사각형', '삼각형', '마름모', '오각형'];
export const FILL_KO = ['빈', '빗금 친', '칠한'];
export const SIZE_KO = ['작은', '중간 크기', '큰'];

export type RuleKind = 'const' | 'prog' | 'perm';

export const valueKo = (a: Attr, v: number) =>
  a === 'shape' ? SHAPE_KO[v] : a === 'count' ? `${v}개` : a === 'fill' ? FILL_KO[v] : SIZE_KO[v];

export function describeCell(c: Cell): string {
  return `${FILL_KO[c.fill]} ${SIZE_KO[c.size]} ${SHAPE_KO[c.shape]} ${c.count}개`;
}

/** 한 속성에 대해 보이는 8칸으로 맞는 규칙과 그 예측값 */
export function inferAttr(cells: (Cell | null)[], a: Attr): { rule: RuleKind; value: number; step?: number }[] {
  const g = (r: number, c: number) => cells[r * 3 + c]?.[a];
  const rows = [0, 1].map((r) => [g(r, 0)!, g(r, 1)!, g(r, 2)!]);
  const r3 = [g(2, 0)!, g(2, 1)!];
  const out: { rule: RuleKind; value: number; step?: number }[] = [];
  if (rows.every((r) => r[0] === r[1] && r[1] === r[2]) && r3[0] === r3[1]) out.push({ rule: 'const', value: r3[0] });
  const step = rows[0][1] - rows[0][0];
  if (step !== 0 && rows.every((r) => r[1] - r[0] === step && r[2] - r[1] === step) && r3[1] - r3[0] === step) {
    const v = r3[1] + step;
    const [lo, hi] = RANGE[a];
    if (v >= lo && v <= hi) out.push({ rule: 'prog', value: v, step });
  }
  const set = new Set(rows[0]);
  if (set.size === 3 && rows[1].every((v) => set.has(v)) && new Set(rows[1]).size === 3 && r3[0] !== r3[1] && r3.every((v) => set.has(v))) {
    out.push({ rule: 'perm', value: [...set].find((v) => !r3.includes(v))! });
  }
  return out;
}

export interface MatrixAnalysis {
  /** 속성마다 하나로 정해진 예측값 (정해지지 않으면 null) */
  predicted: Cell | null;
  /** 보기 가운데 예측과 같은 것들의 번호 */
  matches: number[];
  /** 9칸 전체에서 값이 바뀌는 속성 */
  varying: Attr[];
  rules: Partial<Record<Attr, RuleKind>>;
}

export function analyzeMatrix(cells: (Cell | null)[], options: Cell[]): MatrixAnalysis {
  const pred: Partial<Cell> = {};
  const rules: Partial<Record<Attr, RuleKind>> = {};
  let ok = cells.length === 9 && cells.slice(0, 8).every(Boolean) && cells[8] === null;
  const varying: Attr[] = [];
  for (const a of ATTRS) {
    if (!ok) break;
    const vals = cells.slice(0, 8).map((c) => c![a]);
    if (!vals.every((v) => v === vals[0])) varying.push(a);
    const fits = inferAttr(cells, a);
    const vs = new Set(fits.map((f) => f.value));
    if (vs.size !== 1) {
      ok = false;
      break;
    }
    pred[a] = fits[0].value;
    // 가장 그럴듯한 규칙 이름 (같음 < 진행 < 순환)
    rules[a] = fits.find((f) => f.rule === 'const')?.rule ?? fits.find((f) => f.rule === 'prog')?.rule ?? 'perm';
  }
  if (!ok) return { predicted: null, matches: [], varying, rules };
  const p = pred as Cell;
  const matches = options.map((o, i) => (ATTRS.every((a) => o[a] === p[a]) ? i : -1)).filter((i) => i >= 0);
  return { predicted: p, matches, varying, rules };
}

/** 규칙 설명 (힌트·해설) */
export function ruleKo(a: Attr, rule: RuleKind, cells: (Cell | null)[]): string {
  const name = ATTR_KO[a];
  if (rule === 'const') return `${josa(name, '은', '는')} 한 줄 안에서 모두 같아요`;
  if (rule === 'prog') {
    const step = cells[1]![a] - cells[0]![a];
    if (a === 'count') return `개수는 오른쪽으로 갈수록 ${Math.abs(step)}개씩 ${step > 0 ? '늘어요' : '줄어요'}`;
    return `${josa(name, '은', '는')} 오른쪽으로 갈수록 한 단계씩 ${step > 0 ? '커져요' : '작아져요'}`;
  }
  const vals = [0, 1, 2].map((c) => cells[c]![a]).sort((x, y) => x - y).map((v) => valueKo(a, v));
  return `${josa(name, '은', '는')} 줄마다 세 가지(${vals.join('·')})가 한 번씩 나와요`;
}
