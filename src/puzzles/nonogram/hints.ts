/**
 * 노노그램 3단계 힌트. 틀린 칸이 있으면 먼저 알려 주고,
 * 아니면 등급 판정에 쓰는 같은 논리 솔버로 "다음 한 수"를 찾는다:
 * 줄 단위 추론 → 그래도 없으면 가정·모순.
 */
import type { Hint, HintProvider } from '../../core/types';
import {
  findContradiction, fullMask, isSingle, lineCells, lineClue, lineName, propagate, solveLine, valueOf,
} from './logic';
import type { NonogramMove, NonogramState } from './model';
import { type NonogramPuzzle, type NonogramSolution, parseSolution } from './types';

const cellName = (p: NonogramPuzzle, i: number) => `${Math.floor(i / p.width) + 1}행 ${(i % p.width) + 1}열`;

function toMasks(p: NonogramPuzzle, cells: number[]): Uint8Array {
  const full = fullMask(p);
  return Uint8Array.from(cells, (v) => (v === 0 ? full : v < 0 ? 1 : 1 << v));
}

/** 마스크 → 플레이어 칸 값 (-1 = X) */
const toCell = (m: number) => (valueOf(m) === 0 ? -1 : valueOf(m));

export const nonogramHints: HintProvider<NonogramPuzzle, NonogramSolution, NonogramState, NonogramMove> = {
  next(rec, st) {
    const p = rec.puzzle;
    const sol = parseSolution(rec.solution);
    // 1) 실수
    const wrong = st.cells.findIndex((v, i) => (v > 0 && v !== sol[i]) || (v < 0 && sol[i] > 0));
    if (wrong >= 0) {
      const r = Math.floor(wrong / p.width);
      return {
        kind: 'mistake',
        level1: { text: `판에 잘못 표시한 칸이 있어요. ${r + 1}행을 확인해 보세요.`, mark: { units: [`r${r}`] } },
        level2: { text: `${cellName(p, wrong)} 칸이 틀렸어요.`, mark: { cells: [wrong] } },
        level3: { text: `${cellName(p, wrong)} 칸을 지우세요.`, mark: { cells: [wrong] }, apply: { t: 'paint', cells: [wrong], v: 0 } },
      };
    }
    const masks = toMasks(p, st.cells);
    // 2) 줄 단위 추론: 새로 확정되는 칸이 가장 많은 줄
    let best: { line: number; fill: number[]; cross: number[]; values: number[]; fresh: boolean } | null = null;
    for (let line = 0; line < p.width + p.height; line++) {
      const idx = lineCells(p, line);
      const cur = idx.map((i) => masks[i]);
      const res = solveLine(lineClue(p, line), cur);
      if (!res) continue;
      const fill: number[] = [], cross: number[] = [], values: number[] = [];
      idx.forEach((i, t) => {
        if (st.cells[i] === 0 && isSingle(res[t]) && toCell(res[t]) > 0) {
          fill.push(i);
          values.push(toCell(res[t]));
        }
      });
      idx.forEach((i, t) => {
        if (st.cells[i] === 0 && isSingle(res[t]) && toCell(res[t]) < 0) {
          cross.push(i);
          values.push(-1);
        }
      });
      const n = fill.length + cross.length;
      if (n && (!best || n > best.fill.length + best.cross.length)) {
        best = { line, fill, cross, values, fresh: idx.every((i) => st.cells[i] === 0) };
      }
    }
    if (best) {
      const name = lineName(p, best.line);
      const cells = [...best.fill, ...best.cross];
      const technique = best.fresh
        ? '아직 아무것도 표시하지 않은 줄이에요. 블록을 가장 왼쪽(위쪽)에 붙였을 때와 가장 오른쪽(아래쪽)에 붙였을 때 겹치는 칸을 찾아보세요 — 겹치기.'
        : '이미 표시한 칸과 단서를 맞춰 보세요. 어떤 블록이 어디까지 올 수 있는지 따져 보면 확정되는 칸이 있어요 — 줄 단위 추론.';
      const parts: string[] = [];
      if (best.fill.length) parts.push(`${best.fill.length}칸을 칠하고`);
      if (best.cross.length) parts.push(`${best.cross.length}칸에 X를 표시`);
      const apply: NonogramMove = { t: 'set', items: cells.map((c, k) => [c, best!.values[k]]) };
      return {
        kind: 'deduction',
        level1: { text: `${name}을 보세요.`, mark: { units: [best.line < p.height ? `r${best.line}` : `c${best.line - p.height}`] } },
        level2: { text: technique, techniqueId: best.fresh ? 'overlap' : 'line', mark: { units: [best.line < p.height ? `r${best.line}` : `c${best.line - p.height}`] } },
        level3: {
          text: `${name}의 단서만으로 ${parts.join(', ')}할 수 있어요.`,
          mark: { cells, place: cells.map((c, k) => ({ cell: c, value: best!.values[k] })) },
          apply,
        },
      };
    }
    // 3) 가정·모순 (줄 단위로 더 나아갈 수 없을 때만 여기에 온다)
    if (!propagate(p, masks.slice()).ok) return null;
    // 모순 가정을 찾고, 그 결과 실제로 확정되는 칸(플레이어가 표시할 수 있는 칸)을 결론으로 보여 준다.
    // 컬러 판에서는 "이 색이 아니다"만으로는 표시할 수 없으므로, 그 뒤 줄 추론으로 확정되는 칸까지 이어 간다.
    const color = p.palette.length > 1;
    const probeState = masks.slice();
    let fallback: { pr: NonNullable<ReturnType<typeof findContradiction>>; decided: [number, number][] } | null = null;
    for (let guard = 0; guard < 60; guard++) {
      const pr = findContradiction(p, probeState);
      if (!pr) break;
      probeState[pr.cell] &= ~(1 << pr.value);
      // 결론은 가정한 칸의 행·열에서 바로 확정되는 칸까지만 (판 전체를 풀어 주지 않도록)
      const local = probeState.slice();
      const r = Math.floor(pr.cell / p.width), c = p.height + (pr.cell % p.width);
      for (const line of [r, c]) {
        const idx = lineCells(p, line);
        const res = solveLine(lineClue(p, line), idx.map((i) => local[i]));
        if (res) idx.forEach((i, k) => { local[i] = res[k]; });
      }
      const decided: [number, number][] = [];
      local.forEach((m, i) => {
        if (st.cells[i] === 0 && isSingle(m)) decided.push([i, toCell(m)]);
      });
      if (!decided.length) {
        if (!fallback) {
          const full = probeState.slice();
          propagate(p, full, [r, c]);
          const d: [number, number][] = [];
          full.forEach((m, i) => { if (st.cells[i] === 0 && isSingle(m)) d.push([i, toCell(m)]); });
          if (d.length) fallback = { pr, decided: d };
        }
        continue; // 표시할 수 없는 결론(컬러: "이 색은 아님") — 반영해 두고 다음 가정을 찾는다
      }
      return contradictionHint(p, pr, decided, color, false);
    }
    return fallback ? contradictionHint(p, fallback.pr, fallback.decided, color, true) : null;
  },
};

function contradictionHint(
  p: NonogramPuzzle, pr: { cell: number; value: number; failLine: number }, decided: [number, number][], color: boolean, far: boolean,
): Hint<NonogramMove> {
  const here = cellName(p, pr.cell);
  const assumed = pr.value === 0 ? '비어 있다고' : color ? `${pr.value}번 색으로 칠했다고` : '칠했다고';
  const direct = decided.find(([i]) => i === pr.cell);
  const what = direct
    ? direct[1] > 0 ? (color ? `${direct[1]}번 색으로 칠해야` : '칠해야') : '비어 있어야(X)'
    : null;
  const conclusion = direct && decided.length === 1
    ? `${here} 칸은 ${what} 합니다.`
    : `${here} 칸은 ${pr.value === 0 ? '비어 있을 수 없어요' : color ? `${pr.value}번 색이 될 수 없어요` : '칠할 수 없어요'}. ` +
      `이를 반영해 ${far ? '줄 추론을 이어 가면' : '이 칸의 행과 열을 다시 보면'} ${decided.length}칸이 확정됩니다.`;
  return {
    kind: 'deduction',
    level1: { text: `${here} 칸 주변을 보세요.`, mark: { cells: [pr.cell] } },
    level2: { text: `줄 단위로는 더 진행할 수 없어요. ${here} 칸을 ${assumed} 가정하고 줄 추론을 이어 가 보세요 — 가정·모순.`, techniqueId: 'contradiction', mark: { cells: [pr.cell] } },
    level3: {
      text: `${here} 칸을 ${assumed} 가정하면 ${lineName(p, pr.failLine)}에서 단서와 맞지 않는 모순이 생겨요. 그래서 ${conclusion}`,
      mark: { cells: decided.map(([i]) => i), place: decided.map(([cell, value]) => ({ cell, value })) },
      apply: { t: 'set', items: decided },
    },
  };
}
export type { Hint };
