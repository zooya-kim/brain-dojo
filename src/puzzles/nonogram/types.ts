/** 노노그램 공통 타입. 단서는 [길이, 색] 쌍 (흑백은 색 1). */
export type Clue = [number, number];

export interface NonogramPuzzle {
  width: number;
  height: number;
  rows: Clue[][];
  cols: Clue[][];
  /** 색 1..k 의 표시색. 흑백이면 1개 */
  palette: string[];
  title: string;
}

/** 행 우선 문자열, '0' = 빈칸, '1'..'3' = 색 */
export type NonogramSolution = string;

export function cluesOf(line: number[]): Clue[] {
  const out: Clue[] = [];
  let i = 0;
  while (i < line.length) {
    if (!line[i]) {
      i++;
      continue;
    }
    const c = line[i];
    let n = 0;
    while (i < line.length && line[i] === c) {
      n++;
      i++;
    }
    out.push([n, c]);
  }
  return out;
}

export function cluesFromImage(img: number[], w: number, h: number) {
  const rows: Clue[][] = [];
  const cols: Clue[][] = [];
  for (let r = 0; r < h; r++) rows.push(cluesOf(img.slice(r * w, r * w + w)));
  for (let c = 0; c < w; c++) cols.push(cluesOf(Array.from({ length: h }, (_, r) => img[r * w + c])));
  return { rows, cols };
}

export function parseSolution(s: string): number[] {
  return Array.from(s, (ch) => Number(ch));
}
