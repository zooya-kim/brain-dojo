/**
 * 공간 지각 퍼즐.
 *  opposite: 전개도에서 기준 면과 마주 보는 면 고르기 (R1)
 *  fold:     전개도(방향 있는 무늬)로 만들 수 있는 정육면체 그림 고르기 (R2)
 *  rotate:   왼쪽 쌓기나무를 돌려서 만들 수 있는 것 고르기 (R3)
 *  odd:      나머지와 모양이 다른 하나 고르기 (R3)
 *  views:    앞·오른쪽·위에서 본 모양에 맞는 쌓기 고르기 (R4)
 *
 * 좌표: 정육면체 세계 좌표 x(화면 왼쪽 아래 방향), y(오른쪽 아래 방향), z(위).
 * 그림에 보이는 면은 +x(왼쪽 앞), +y(오른쪽 앞), +z(위).
 */

/** 전개도 한 칸: 칸 위치, 무늬, 무늬를 시계 방향으로 90°×rot 돌림 */
export interface NetFace {
  x: number;
  y: number;
  glyph: string;
  rot: number;
}

/**
 * 정육면체 그림의 보이는 한 면: 전개도 칸 번호 + 무늬 좌표(전개도 칸 기준) → 그림 면 기준 좌표 행렬 [a,b,c,d]
 * (U,V) = (a·u + b·v, c·u + d·v)
 */
export interface FaceView {
  face: number;
  m: [number, number, number, number];
}
/** [+x 면, +y 면, +z 면] */
export type CubeView = [FaceView, FaceView, FaceView];

export type Cell3 = [number, number, number];

/** 보기마다 왜 맞는지/틀리는지 (힌트·해설용, 검증에는 쓰지 않는다) */
export type Why = 'ok' | 'rot' | 'mirror' | 'swap' | 'opp' | 'changed' | string;

export type SpatialPuzzle =
  | { mode: 'opposite'; net: NetFace[]; target: number; options: number[] }
  | { mode: 'fold'; net: NetFace[]; options: CubeView[]; why: Why[] }
  | { mode: 'rotate'; ref: Cell3[]; options: Cell3[][]; why: Why[] }
  | { mode: 'odd'; options: Cell3[][]; why: Why[] }
  | {
      mode: 'views';
      /** 바닥 격자 크기 (x 방향 nx 줄, y 방향 ny 칸) */
      nx: number;
      ny: number;
      /** 앞(+x 쪽)에서 본 모양: y 순서로 각 칸 높이 */
      front: number[];
      /** 오른쪽(+y 쪽)에서 본 모양: 왼쪽부터 x 큰 순서로 높이 */
      side: number[];
      /** 위에서 본 모양: 행 x(위=0), 열 y. 1 = 블록 있음 */
      top: number[];
      /** 보기: 칸 (x,y) → x*ny+y 의 높이 */
      options: number[][];
      why: Why[];
    };

/** 정답 보기 번호 (0부터) */
export type SpatialSolution = number;
