import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import type { PuzzleRecord, Round } from '../src/core/types';
import {
  ROTATIONS, canonKey, faceMatrix, fold, mirrorCells, oppositeOf, validViewKeys, viewKey, viewOf, viewsOf, visibleTris,
} from '../src/puzzles/brain/spatial/cube';
import { make } from '../src/puzzles/brain/spatial/generator';
import { MIRROR, glyphKey, I2, mul2, rotPow, type Mat2 } from '../src/puzzles/brain/spatial/glyphs';
import { def } from '../src/puzzles/brain/spatial/kind';
import type { Cell3, NetFace, SpatialPuzzle } from '../src/puzzles/brain/spatial/types';

type Rec = PuzzleRecord<SpatialPuzzle, number>;
const generatorForTest = (r: Round, rng: ReturnType<typeof createRng>) => {
  for (let i = 0; i < 500; i++) {
    const m = make(r, rng, []);
    if (m) return m;
  }
  return null;
};
const pool = (r: number): Rec[] => JSON.parse(readFileSync(join(__dirname, '..', 'src', 'data', `spatial.r${r}.json`), 'utf8'));

const CROSS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 }];

describe('전개도 접기', () => {
  it('십자 전개도: 한 칸 건너 일직선인 면끼리 마주 본다', () => {
    const f = fold(CROSS)!;
    expect(f).not.toBeNull();
    expect(oppositeOf(f, 0)).toBe(4);
    expect(oppositeOf(f, 1)).toBe(3);
    expect(oppositeOf(f, 2)).toBe(5);
  });
  it('2×2 덩어리가 있는 모양은 전개도가 아니다', () => {
    expect(fold([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }])).toBeNull();
  });
  it('회전 24가지, 모두 서로 다름', () => {
    expect(ROTATIONS.length).toBe(24);
    expect(new Set(ROTATIONS.map((r) => r.join())).size).toBe(24);
  });
  it('그림: 전개도에서 붙은 두 면은 정육면체 그림에서도 같은 변으로 붙고, 무늬는 뒤집히지 않는다', () => {
    for (const rec of pool(2)) {
      const net = (rec.puzzle as Extract<SpatialPuzzle, { mode: 'fold' }>).net;
      const frames = fold(net)!;
      for (const R of ROTATIONS) {
        const v = viewOf(frames, R);
        const pt = (d: number, u: number, w: number) => {
          const m = faceMatrix(d, v[d].m, 60, 0.01);
          return [m[0] * u + m[2] * w + m[4], m[1] * u + m[3] * w + m[5]].map((x) => Math.round(x * 1000) / 1000).join(',');
        };
        for (let d = 0; d < 3; d++) {
          const m = faceMatrix(d, v[d].m, 60, 0.01);
          expect(m[0] * m[3] - m[1] * m[2]).toBeGreaterThan(0);
        }
        for (let d = 0; d < 3; d++) for (let e = 0; e < 3; e++) {
          const A = net[v[d].face], B = net[v[e].face];
          const dx = B.x - A.x, dy = B.y - A.y;
          if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
          // A 의 맞닿은 변 양 끝 = B 의 맞닿은 변 양 끝 (전개도 좌표 기준)
          const ends = dx ? [[50 * dx, -50], [50 * dx, 50]] : [[-50, 50 * dy], [50, 50 * dy]];
          const a = ends.map(([u, w]) => pt(d, u, w)).sort();
          const b = ends.map(([u, w]) => pt(e, u - 100 * dx, w - 100 * dy)).sort();
          expect(a).toEqual(b);
        }
      }
    }
  });
});

describe('무늬 대칭', () => {
  it('화살표는 좌우 대칭, F 는 아니다, 동그라미는 돌려도 같다', () => {
    expect(glyphKey('arrow', MIRROR)).toBe(glyphKey('arrow', I2));
    expect(glyphKey('F', MIRROR)).not.toBe(glyphKey('F', I2));
    expect(glyphKey('circle', rotPow(1))).toBe(glyphKey('circle', I2));
    expect(glyphKey('Z', rotPow(2))).toBe(glyphKey('Z', I2));
    expect(glyphKey('L', rotPow(1))).not.toBe(glyphKey('L', I2));
  });
  it('방향 무늬 전개도의 24가지 그림은 모두 다르다', () => {
    const net: NetFace[] = CROSS.map((c, i) => ({ ...c, glyph: ['arrow', 'F', 'L', 'T', 'Z', 'cdot'][i], rot: i % 4 }));
    expect(validViewKeys(net).size).toBe(24);
    // 한 면의 무늬만 돌린 그림은 접어서 나올 수 없다
    const v = viewOf(fold(net)!, ROTATIONS[5]);
    const bad = v.map((f, i) => (i === 0 ? { ...f, m: mul2(f.m as Mat2, rotPow(1)) } : f)) as typeof v;
    expect(validViewKeys(net).has(viewKey(net, bad))).toBe(false);
  });
});

describe('쌓기나무', () => {
  const L: Cell3[] = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [2, 1, 0], [2, 1, 1]];
  it('돌려도 같은 키, 거울상은 다른 키', () => {
    for (const R of ROTATIONS) expect(canonKey(L.map(([x, y, z]) => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z] as Cell3))).toBe(canonKey(L));
    expect(canonKey(mirrorCells(L))).not.toBe(canonKey(L));
  });
  it('보임 검사: 앞 블록에 완전히 가려진 블록은 0 조각', () => {
    const v = visibleTris([[0, 0, 0], [1, 1, 1], [1, 0, 1], [0, 1, 1], [1, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]]);
    expect(v.per[0]).toBe(0);
    expect(visibleTris([[0, 0, 0]]).per[0]).toBe(6);
  });
  it('세 방향에서 본 모양', () => {
    // 3×3, (x=2,y=0) 높이 3, (x=0,y=2) 높이 1
    const h = [0, 0, 1, 0, 0, 0, 3, 0, 0];
    expect(viewsOf(h, 3, 3)).toEqual({ front: [3, 0, 1], side: [3, 0, 1], top: [0, 0, 1, 0, 0, 0, 1, 0, 0] });
  });
});

describe('공간 지각 풀·모델·힌트', () => {
  it('라운드별 유형 (R1 마주 보는 면, R2 전개도→정육면체, R3 쌓기나무 회전, R4 3면도)', () => {
    const modes = [1, 2, 3, 4].map((r) => new Set(pool(r).map((x) => x.puzzle.mode)));
    expect([...modes[0]]).toEqual(['opposite']);
    expect([...modes[1]]).toEqual(['fold']);
    expect([...modes[2]].every((m) => m === 'rotate' || m === 'odd')).toBe(true);
    expect([...modes[3]]).toEqual(['views']);
  });
  it('정답 고르기 → 정답, 다른 보기 → 오답, 힌트 적용 → 정답', () => {
    for (const r of [1, 2, 3, 4]) {
      for (const rec of pool(r)) {
        const n = rec.puzzle.options.length;
        for (let i = 0; i < n; i++) {
          const st = def.model.apply(def.model.init(rec), { t: 'answer', value: String(i) }, rec);
          expect(def.model.check(rec, st)).toEqual({ complete: true, correct: i === rec.solution });
        }
        const h = def.hints.next(rec, def.model.init(rec))!;
        expect(h.level3.text).toContain(`${rec.solution + 1}번`);
        const st = def.model.apply(def.model.init(rec), h.level3.apply, rec);
        expect(def.model.check(rec, st).correct).toBe(true);
        expect(rec.explanation?.length ?? 0).toBeGreaterThan(10);
      }
    }
  });
  it('생성기는 같은 시드에서 같은 문제를 만든다', () => {
    for (const r of [1, 2, 3, 4] as Round[]) {
      expect(JSON.stringify(generatorForTest(r, createRng(11)))).toBe(JSON.stringify(generatorForTest(r, createRng(11))));
    }
  });
});
