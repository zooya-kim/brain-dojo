/** 9×9 스도쿠 기본 구조: 단위(행·열·상자), 이웃, 비트 연산, 한국어 이름 */

export const ALL = 0x1ff;
export const bit = (d: number) => 1 << (d - 1);

export function popcount(m: number): number {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
}

export function digitsOf(m: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d);
  return out;
}

export const rowOf = (c: number) => Math.floor(c / 9);
export const colOf = (c: number) => c % 9;
export const boxOf = (c: number) => Math.floor(rowOf(c) / 3) * 3 + Math.floor(colOf(c) / 3);

/** 0~8 행, 9~17 열, 18~26 상자 */
export const UNITS: number[][] = [];
for (let r = 0; r < 9; r++) UNITS.push(Array.from({ length: 9 }, (_, i) => r * 9 + i));
for (let c = 0; c < 9; c++) UNITS.push(Array.from({ length: 9 }, (_, i) => i * 9 + c));
for (let b = 0; b < 9; b++) {
  const r0 = Math.floor(b / 3) * 3;
  const c0 = (b % 3) * 3;
  const cells: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cells.push((r0 + i) * 9 + c0 + j);
  UNITS.push(cells);
}

export const CELL_UNITS: number[][] = Array.from({ length: 81 }, (_, c) => [rowOf(c), 9 + colOf(c), 18 + boxOf(c)]);

export const PEERS: number[][] = Array.from({ length: 81 }, (_, c) => {
  const s = new Set<number>();
  for (const u of CELL_UNITS[c]) for (const x of UNITS[u]) if (x !== c) s.add(x);
  return [...s].sort((a, b) => a - b);
});

const PEER_SET: Uint8Array[] = PEERS.map((ps) => {
  const a = new Uint8Array(81);
  for (const p of ps) a[p] = 1;
  return a;
});
export const sees = (a: number, b: number) => a !== b && PEER_SET[a][b] === 1;

export const unitKind = (u: number): 'row' | 'col' | 'box' | 'diag' => (u < 9 ? 'row' : u < 18 ? 'col' : u < 27 ? 'box' : 'diag');

// ── 변형 스도쿠: 문제마다 달라지는 구조 (단위·이웃·짝수 칸·케이지) ──
export type Variant = 'classic' | 'diagonal' | 'evenodd' | 'killer';
export interface Cage { cells: number[]; sum: number }

/** 짝수 후보 마스크 (2·4·6·8) */
export const EVEN = bit(2) | bit(4) | bit(6) | bit(8);
/** 27 = ↘ 대각선(1행 1열 → 9행 9열), 28 = ↙ 대각선(1행 9열 → 9행 1열) */
export const DIAG_UNITS: number[][] = [
  Array.from({ length: 9 }, (_, i) => i * 9 + i),
  Array.from({ length: 9 }, (_, i) => i * 9 + (8 - i)),
];

export interface Geo {
  variant: Variant;
  /** 모든 숫자가 한 번씩 들어가는 단위: 0~26 (+ 대각선 27·28) */
  units: number[][];
  cellUnits: number[][];
  /** 같은 숫자가 올 수 없는 칸 (단위 + 같은 케이지) */
  peers: number[][];
  peerSet: Uint8Array[];
  /** 칸별 허용 숫자 마스크 (짝수 칸 = EVEN) */
  allowed: number[];
  even: number[];
  cages: Cage[];
  /** 칸 → 케이지 번호 (-1 = 없음) */
  cageOf: number[];
  /** 상자 → 행 → 열 (→ 대각선) 순서 */
  boxFirst: number[];
  /** 포인팅에서 상자와 겹쳐 볼 줄 (행·열·대각선) */
  lines: number[];
}

function buildGeo(variant: Variant, even: number[], cages: Cage[]): Geo {
  const diag = variant === 'diagonal';
  const units = diag ? [...UNITS, ...DIAG_UNITS] : UNITS;
  const cellUnits = diag
    ? CELL_UNITS.map((us, c) => [...us, ...(DIAG_UNITS[0].includes(c) ? [27] : []), ...(DIAG_UNITS[1].includes(c) ? [28] : [])])
    : CELL_UNITS;
  const cageOf = new Array(81).fill(-1);
  cages.forEach((cg, i) => cg.cells.forEach((c) => (cageOf[c] = i)));
  const classicPeers = !diag && !cages.length;
  const peers = classicPeers
    ? PEERS
    : Array.from({ length: 81 }, (_, c) => {
      const s = new Set<number>();
      for (const u of cellUnits[c]) for (const x of units[u]) if (x !== c) s.add(x);
      if (cageOf[c] >= 0) for (const x of cages[cageOf[c]].cells) if (x !== c) s.add(x);
      return [...s].sort((a, b) => a - b);
    });
  const peerSet = classicPeers ? PEER_SET : peers.map((ps) => {
    const a = new Uint8Array(81);
    for (const p of ps) a[p] = 1;
    return a;
  });
  const allowed = new Array(81).fill(ALL);
  for (const c of even) allowed[c] = EVEN;
  const boxFirst = diag ? [...BOX_FIRST_CLASSIC, 27, 28] : BOX_FIRST_CLASSIC;
  const lines = diag ? [27, 28] : [];
  return { variant, units, cellUnits, peers, peerSet, allowed, even, cages, cageOf, boxFirst, lines };
}

const BOX_FIRST_CLASSIC = [...Array.from({ length: 9 }, (_, i) => 18 + i), ...Array.from({ length: 18 }, (_, i) => i)];

/** 클래식 스도쿠 구조 (기존 동작과 똑같은 배열을 그대로 쓴다) */
export const CLASSIC: Geo = buildGeo('classic', [], []);

export interface VariantSpec { variant?: Variant; even?: number[]; cages?: Cage[] }

const geoCache = new WeakMap<object, Geo>();
/** 문제 → 구조 (변형 정보가 없으면 클래식) */
export function geometryOf(p: VariantSpec): Geo {
  if (!p.variant || p.variant === 'classic') return CLASSIC;
  const hit = geoCache.get(p);
  if (hit) return hit;
  const g = buildGeo(p.variant, p.variant === 'evenodd' ? p.even ?? [] : [], p.variant === 'killer' ? p.cages ?? [] : []);
  geoCache.set(p, g);
  return g;
}

export const VARIANT_RULE: Record<Variant, string> = {
  classic: '',
  diagonal: '대각선 스도쿠: 두 대각선에도 1~9가 한 번씩만 들어갑니다.',
  evenodd: '짝홀 스도쿠: 회색 칸에는 짝수(2·4·6·8)만 들어갑니다.',
  killer: '킬러 스도쿠: 점선 케이지 안 숫자의 합은 왼쪽 위의 수와 같고, 케이지 안에서는 숫자가 겹치지 않습니다.',
};

export const VARIANT_NAME: Record<Variant, string> = {
  classic: '클래식', diagonal: '대각선', evenodd: '짝홀', killer: '킬러',
};

// ── 한국어 표기 ────────────────────────────────
import { josaD } from '../../core/korean';
export { josaD };

/** '로/으로' (ㄹ 받침은 '로') */
export function josaRo(d: number): string {
  return `${d}${[0, 3, 6].includes(d % 10) ? '으로' : '로'}`;
}

/** '이에요/예요' */
export const ieyo = (d: number) => josaD(d, '이에요', '예요');

/** 숫자 목록 + 조사 (마지막 숫자 기준) */
export function josaList(ds: number[], withBatchim: string, without: string): string {
  return ds.slice(0, -1).join('·') + (ds.length > 1 ? '·' : '') + josaD(ds[ds.length - 1], withBatchim, without);
}

export const DIAG_NAMES = ['↘ 대각선', '↙ 대각선'];

export function unitName(u: number): string {
  if (u < 9) return `${u + 1}행`;
  if (u < 18) return `${u - 8}열`;
  if (u < 27) return `${u - 17}번 상자`;
  return DIAG_NAMES[u - 27];
}

/** 단위 이름 + 목적격 조사 */
export function unitObj(u: number): string {
  return u < 18 || u >= 27 ? `${unitName(u)}을` : `${unitName(u)}를`;
}

export function cellName(c: number): string {
  return `${rowOf(c) + 1}행 ${colOf(c) + 1}열`;
}

export function cellList(cells: number[]): string {
  return cells.map(cellName).join(', ');
}

export function digitList(ds: number[]): string {
  return ds.join('·');
}

export function parseGrid(s: string): number[] {
  return Array.from(s, (ch) => (ch >= '1' && ch <= '9' ? Number(ch) : 0));
}

export function gridToString(v: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < 81; i++) s += v[i] ? String(v[i]) : '0';
  return s;
}
