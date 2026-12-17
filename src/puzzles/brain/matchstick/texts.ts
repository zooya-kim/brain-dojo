/** 성냥개비: 힌트·해설 문장 (generator 와 kind 가 함께 쓴다) */
import { hasBatchim } from '../../../core/korean';
import { eqSlots, eqSymbols, eqText, readShape, sizeCounts, slotOfPos, toCfg, positionCount, type Found } from './logic';
import type { EqPuzzle, ShapePuzzle } from './types';

const OP_WORD: Record<string, string> = { '+': '더하기', '-': '빼기', '=': '등호' };
/** 받침 판단용 읽기 */
const reading = (s: string) => OP_WORD[s] ?? s;
const shown = (s: string) => `‘${s === '-' ? '−' : s}’`;
/** ‘9’를 / ‘+’를 */
export const symJosa = (s: string, a: string, b: string) => `${shown(s)}${hasBatchim(reading(s)) ? a : b}`;
/** ‘7’로 / ‘6’으로 / ‘+’로 */
export const symRo = (s: string) => {
  const r = reading(s);
  const rieul = ['1', '7', '8'].includes(r);
  return `${shown(s)}${!rieul && hasBatchim(r) ? '으로' : '로'}`;
};
/** 문장 끝 '…이에요/예요' */
export const iEyo = (w: string) => `${w}${hasBatchim(w) ? '이에요' : '예요'}`;
export const iGa = (w: string) => `${w}${hasBatchim(w) ? '이' : '가'}`;

export interface EqChange {
  slot: number;
  before: string;
  after: string;
  isOp: boolean;
}

export function eqChanges(p: EqPuzzle, sol: Found): EqChange[] {
  const total = positionCount(p);
  const a = eqSymbols(p.layout, toCfg(total, p.sticks));
  const b = eqSymbols(p.layout, toCfg(total, sol.sticks));
  const slots = new Set([...sol.removed, ...sol.added].map((x) => slotOfPos(p.layout, x)));
  const types = eqSlots(p.layout);
  return [...slots].sort((x, y) => x - y).map((slot) => ({
    slot, before: a[slot] ?? '?', after: b[slot] ?? '?', isOp: types[slot].type === 'o',
  }));
}

export const changeText = (c: EqChange) => `${symJosa(c.before, '을', '를')} ${symRo(c.after)}`;

export function eqStartText(p: EqPuzzle) {
  return eqText(p.layout, eqSymbols(p.layout, toCfg(positionCount(p), p.sticks)));
}
export function eqSolText(p: EqPuzzle, sol: Found) {
  return eqText(p.layout, eqSymbols(p.layout, toCfg(positionCount(p), sol.sticks)));
}

export function eqExplanation(p: EqPuzzle, sol: Found): string {
  const ch = eqChanges(p, sol);
  const text = eqSolText(p, sol);
  const moved = p.k === 1 ? '성냥개비 하나를 옮겨' : `성냥개비 ${p.k}개를 옮겨`;
  return `${moved} ${ch.map(changeText).join(', ')} 바꾸면 ${iGa(text)} 되어 등식이 맞아요.`;
}

// ── 도형 ─────────────────────────────────────────
export function composition(w: number, h: number, sticks: number[]): string {
  const r = readShape(w, h, toCfg(positionCount({ kind: 'shape', w, h, sticks, k: 0, target: 0 }), sticks));
  const counts = sizeCounts(w, h, r.squares);
  const parts = counts.map((n, i) => (n ? `${i + 1}×${i + 1} 정사각형 ${n}개` : '')).filter(Boolean);
  return parts.length ? parts.join(', ') : '정사각형 없음';
}

export const condText = (c: ShapePuzzle['cond']) =>
  c === 'same-size' ? '모든 정사각형의 크기가 같아야 해요.' : c === 'no-share' ? '정사각형끼리 개비를 함께 쓰면 안 돼요.' : '';

export function shapeExplanation(p: ShapePuzzle, sol: Found): string {
  const extra = p.cond === 'same-size' ? ' 모든 정사각형의 크기도 같아요.' : p.cond === 'no-share' ? ' 정사각형끼리 함께 쓰는 개비도 없어요.' : '';
  return `개비 ${p.k}개를 옮기면 ${composition(p.w, p.h, sol.sticks)}, 모두 ${p.target}개의 정사각형이 되고 남는 개비가 없어요.${extra}`;
}
