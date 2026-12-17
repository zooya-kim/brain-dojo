import type { HintMark } from '../../../core/types';
import { bit, boxOf, CLASSIC, colOf, DIAG_NAMES, DIAG_UNITS, type Geo, rowOf, UNITS } from '../grid';
import './variant.css';

/** '4행' / '5열' / '3번 상자' / '↘ 대각선' → 칸 목록 */
export function unitCells(name: string): number[] {
  const di = DIAG_NAMES.indexOf(name);
  if (di >= 0) return DIAG_UNITS[di];
  const n = parseInt(name, 10);
  if (name.endsWith('행')) return UNITS[n - 1];
  if (name.endsWith('열')) return UNITS[8 + n];
  if (name.endsWith('상자')) return UNITS[17 + n];
  return [];
}

export interface SudokuGridProps {
  values: number[];
  givens: number[];
  notes: number[];
  selected?: number | null;
  conflicts?: Set<number>;
  mark?: HintMark | null;
  onCell?: (cell: number) => void;
  small?: boolean;
  /** 메모가 없어도 후보를 보여 줄 때 (기법 도감 예시) */
  showCands?: number[];
  /** 변형 구조 (대각선·짝수 칸·케이지). 없으면 클래식 */
  geo?: Geo;
}

/** 케이지 테두리: 칸 안쪽으로 살짝 들인 점선 (100 = 한 칸) */
const INSET = 8;
function cagePath(geo: Geo): string {
  const own = geo.cageOf;
  const same = (c: number, r: number, k: number) => r >= 0 && r < 9 && k >= 0 && k < 9 && own[r * 9 + k] === own[c];
  let d = '';
  for (let c = 0; c < 81; c++) {
    if (own[c] < 0) continue;
    const r = rowOf(c), k = colOf(c);
    const x0 = k * 100, y0 = r * 100, x1 = x0 + 100, y1 = y0 + 100;
    // 변의 시작·끝 좌표: 이웃이 같은 케이지면 이어 붙이고, 오목한 모서리면 안쪽으로 꺾인다
    const ext = (alongSame: boolean, diagSame: boolean, base: number, dir: 1 | -1) =>
      alongSame ? (diagSame ? base - dir * INSET : base) : base + dir * INSET;
    if (!same(c, r - 1, k)) {
      const y = y0 + INSET;
      d += `M${ext(same(c, r, k - 1), same(c, r - 1, k - 1), x0, 1)} ${y}H${ext(same(c, r, k + 1), same(c, r - 1, k + 1), x1, -1)}`;
    }
    if (!same(c, r + 1, k)) {
      const y = y1 - INSET;
      d += `M${ext(same(c, r, k - 1), same(c, r + 1, k - 1), x0, 1)} ${y}H${ext(same(c, r, k + 1), same(c, r + 1, k + 1), x1, -1)}`;
    }
    if (!same(c, r, k - 1)) {
      const x = x0 + INSET;
      d += `M${x} ${ext(same(c, r - 1, k), same(c, r - 1, k - 1), y0, 1)}V${ext(same(c, r + 1, k), same(c, r + 1, k - 1), y1, -1)}`;
    }
    if (!same(c, r, k + 1)) {
      const x = x1 - INSET;
      d += `M${x} ${ext(same(c, r - 1, k), same(c, r - 1, k + 1), y0, 1)}V${ext(same(c, r + 1, k), same(c, r + 1, k + 1), y1, -1)}`;
    }
  }
  return d;
}

export function SudokuGrid({ values, givens, notes, selected = null, conflicts, mark, onCell, small, showCands, geo = CLASSIC }: SudokuGridProps) {
  const area = new Set<number>();
  for (const u of mark?.units ?? []) unitCells(u).forEach((c) => area.add(c));
  const focus = new Set(mark?.cells ?? []);
  const pattern = new Set(mark?.pattern ?? []);
  const elim = new Map<number, number>();
  for (const e of mark?.eliminate ?? []) elim.set(e.cell, (elim.get(e.cell) ?? 0) | bit(e.digit));
  const place = new Map<number, number>();
  for (const p of mark?.place ?? []) place.set(p.cell, p.value);
  const selVal = selected !== null ? values[selected] : 0;
  const even = new Set(geo.even);
  /** 케이지 합은 케이지의 첫 칸(가장 위·왼쪽)에 */
  const sumAt = new Map<number, number>();
  for (const cg of geo.cages) sumAt.set(Math.min(...cg.cells), cg.sum);
  const peerOf = (c: number, s: number) =>
    rowOf(c) === rowOf(s) || colOf(c) === colOf(s) || boxOf(c) === boxOf(s) || (geo !== CLASSIC && geo.peerSet[s][c] === 1);

  return (
    <div className={`sdk-grid${small ? ' small' : ''}${geo.variant !== 'classic' ? ` sdk-v-${geo.variant}` : ''}`} role="grid" aria-label="스도쿠 판">
      {values.map((v, c) => {
        const cls = ['sdk-cell'];
        if (givens[c]) cls.push('given');
        else if (v) cls.push('user');
        if (selected !== null) {
          if (c === selected) cls.push('selected');
          else if (peerOf(c, selected)) cls.push('peer');
          if (selVal && v === selVal && c !== selected) cls.push('same');
        }
        if (conflicts?.has(c)) cls.push('conflict');
        if (area.has(c)) cls.push('hint-area');
        if (pattern.has(c)) cls.push('hint-pattern');
        if (focus.has(c)) cls.push('hint-focus');
        if (colOf(c) % 3 === 2 && colOf(c) !== 8) cls.push('br');
        if (rowOf(c) % 3 === 2 && rowOf(c) !== 8) cls.push('bb');
        const cand = v ? 0 : (notes[c] || showCands?.[c] || 0) | (elim.get(c) ?? 0);
        return (
          <div
            key={c}
            role="gridcell"
            aria-label={`${rowOf(c) + 1}행 ${colOf(c) + 1}열 ${v || '빈칸'}`}
            className={cls.join(' ')}
            onPointerDown={onCell ? (e) => { e.preventDefault(); onCell(c); } : undefined}
          >
            {even.has(c) && <span className="sdk-even" aria-hidden="true" />}
            {sumAt.has(c) && <span className="sdk-cage-sum num" aria-label={`케이지 합 ${sumAt.get(c)}`}>{sumAt.get(c)}</span>}
            {v ? (
              <span className="sdk-val num">{v}</span>
            ) : place.has(c) ? (
              <span className="sdk-val ghost num">{place.get(c)}</span>
            ) : cand ? (
              <span className="sdk-notes num">
                {Array.from({ length: 9 }, (_, i) => {
                  const d = i + 1;
                  const has = cand & bit(d);
                  const isElim = (elim.get(c) ?? 0) & bit(d);
                  const hl = selVal === d && has;
                  return (
                    <i key={d} className={isElim ? 'elim' : hl ? 'hl' : undefined}>
                      {has ? d : ''}
                    </i>
                  );
                })}
              </span>
            ) : null}
          </div>
        );
      })}
      {(geo.variant === 'diagonal' || geo.cages.length > 0) && (
        <svg className="sdk-overlay" viewBox="0 0 900 900" preserveAspectRatio="none" aria-hidden="true">
          {geo.variant === 'diagonal' && <path className="sdk-diag" d="M0 0L900 900M900 0L0 900" />}
          {geo.cages.length > 0 && <path className="sdk-cage" d={cagePath(geo)} />}
        </svg>
      )}
    </div>
  );
}
