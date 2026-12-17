/**
 * 면 무늬. 좌표는 면 가운데가 (0,0), 면 한 변 = 100 (−50..50), y 는 아래쪽이 +.
 * 선분 [x1,y1,x2,y2], 점 [cx,cy,r](채움), 고리 [cx,cy,r](선).
 */
export interface Glyph {
  name: string;
  segs: number[][];
  dots?: number[][];
  rings?: number[][];
}

function polygon(pts: number[][]): number[][] {
  return pts.map((p, i) => [...p, ...pts[(i + 1) % pts.length]]);
}

function starPts(): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 13 : 32;
    out.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r) + 3]);
  }
  return out;
}

/** 대칭 도형 (R1: 마주 보는 면 찾기) */
export const SHAPES: Record<string, Glyph> = {
  star: { name: '별', segs: polygon(starPts()) },
  circle: { name: '동그라미', segs: [], rings: [[0, 0, 26]] },
  tri: { name: '세모', segs: polygon([[0, -28], [28, 22], [-28, 22]]) },
  square: { name: '네모', segs: polygon([[-24, -24], [24, -24], [24, 24], [-24, 24]]) },
  diamond: { name: '마름모', segs: polygon([[0, -30], [26, 0], [0, 30], [-26, 0]]) },
  cross: { name: '십자', segs: [[0, -28, 0, 28], [-28, 0, 28, 0]] },
  dot: { name: '점', segs: [], dots: [[0, 0, 11]] },
};

/** 방향이 있는 무늬 (R2: 전개도 → 정육면체) */
export const ORIENTED: Record<string, Glyph> = {
  arrow: { name: '화살표', segs: [[0, 30, 0, -30], [0, -30, -16, -14], [0, -30, 16, -14]] },
  F: { name: 'F', segs: [[-14, -30, -14, 30], [-14, -30, 18, -30], [-14, 0, 10, 0]] },
  L: { name: 'ㄴ', segs: [[-18, -30, -18, 26], [-18, 26, 22, 26]] },
  T: { name: 'T', segs: [[-26, -26, 26, -26], [0, -26, 0, 30]] },
  Z: { name: 'Z', segs: [[-22, -26, 22, -26], [22, -26, -22, 26], [-22, 26, 22, 26]] },
  cdot: { name: '점', segs: [], dots: [[-24, -24, 9]] },
};

export const GLYPHS: Record<string, Glyph> = { ...SHAPES, ...ORIENTED };

export type Mat2 = [number, number, number, number];
export const I2: Mat2 = [1, 0, 0, 1];
/** 시계 방향 90° (화면 y 아래) : (u,v) → (−v, u) */
export const R90: Mat2 = [0, -1, 1, 0];
export const MIRROR: Mat2 = [-1, 0, 0, 1];

export function mul2(a: Mat2, b: Mat2): Mat2 {
  return [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]];
}
export function rotPow(k: number): Mat2 {
  let m = I2;
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) m = mul2(R90, m);
  return m;
}
const ap = (m: Mat2, x: number, y: number) => [m[0] * x + m[1] * y, m[2] * x + m[3] * y];

/** 무늬를 행렬로 옮긴 뒤 모양 키 (같은 그림이면 같은 키) */
export function glyphKey(id: string, m: Mat2): string {
  const g = GLYPHS[id];
  const segs = g.segs.map(([a, b, c, d]) => {
    const p = ap(m, a, b).join(','), q = ap(m, c, d).join(',');
    return p < q ? `${p}-${q}` : `${q}-${p}`;
  });
  const dots = (g.dots ?? []).map(([x, y, r]) => `d${ap(m, x, y).join(',')},${r}`);
  const rings = (g.rings ?? []).map(([x, y, r]) => `r${ap(m, x, y).join(',')},${r}`);
  return [...segs, ...dots, ...rings].sort().join(' ');
}
