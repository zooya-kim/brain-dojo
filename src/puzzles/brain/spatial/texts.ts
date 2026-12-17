/** 공간 지각: 문제 글·보기별 이유·해설 (kind 와 generator 가 함께 쓴다) */
import { josa } from '../../../core/korean';
import { fold, oppositeOf, viewsOf } from './cube';
import { GLYPHS } from './glyphs';
import type { SpatialPuzzle } from './types';

export const glyphName = (id: string) => GLYPHS[id]?.name ?? id;

export function questionText(p: SpatialPuzzle): string {
  switch (p.mode) {
    case 'opposite':
      return `전개도를 접어 정육면체를 만들 때, **${glyphName(p.net[p.target].glyph)}** 면과 마주 보는 면은 어느 것일까요?`;
    case 'fold':
      return '이 전개도를 접어서 만들 수 있는 정육면체는 어느 것일까요? 무늬의 방향까지 맞아야 해요.';
    case 'rotate':
      return '다음 중 위의 쌓기나무 모양을 **돌려서** 만들 수 있는 것은 어느 것일까요? (뒤집기는 안 돼요)';
    case 'odd':
      return '네 모양 중 셋은 같은 모양을 돌려 놓은 것이에요. **모양이 다른 하나**는 어느 것일까요?';
    case 'views':
      return '앞, 오른쪽, 위에서 본 모양이 아래와 같은 쌓기나무는 어느 것일까요? 블록은 바닥이나 다른 블록 위에만 놓여요.';
  }
}

const VIEW_NAME: Record<string, string> = { front: '앞에서 본 모양', side: '오른쪽에서 본 모양', top: '위에서 본 모양' };

/** 보기 하나가 왜 틀렸는지 (정답이면 '') */
export function reasonOf(p: SpatialPuzzle, i: number, answer: number): string {
  if (i === answer) return '';
  if (p.mode === 'opposite') return '';
  const w = p.why[i] ?? '';
  const [kind, arg] = w.split(':');
  if (p.mode === 'fold') {
    if (kind === 'rot') return `${i + 1}번은 ${josa(glyphName(p.net[Number(arg)].glyph), '이', '가')} 그려진 방향이 맞지 않아요`;
    if (kind === 'mirror') return `${i + 1}번은 ${josa(glyphName(p.net[Number(arg)].glyph), '이', '가')} 거울에 비친 것처럼 뒤집혀 있어요`;
    if (kind === 'swap') {
      const [a, b] = arg.split(',').map((x) => glyphName(p.net[Number(x)].glyph));
      return `${i + 1}번은 ${josa(a, '과', '와')} ${b}의 자리가 바뀌었어요`;
    }
    return `${i + 1}번은 세 면이 둘러선 순서가 전개도와 반대예요`;
  }
  if (p.mode === 'rotate' || p.mode === 'odd') {
    if (kind === 'mirror') return `${i + 1}번은 거울에 비친 모양이라 돌려서는 만들 수 없어요`;
    return `${i + 1}번은 블록 하나의 위치가 달라요`;
  }
  const v = viewsOf(p.options[i], p.nx, p.ny);
  const bad = (['front', 'side', 'top'] as const).filter((k) => v[k].join() !== p[k].join());
  // 세 이름 모두 '모양'으로 끝나므로 조사는 '이'
  return `${i + 1}번은 ${bad.map((k) => VIEW_NAME[k]).join(', ')}이 달라요`;
}

export function reasonsText(p: SpatialPuzzle, answer: number): string {
  if (p.mode === 'odd') {
    return p.why[answer] === 'mirror'
      ? `${answer + 1}번은 다른 셋을 거울에 비친 모양이라, 돌려서는 다른 셋과 같아지지 않아요.`
      : `${answer + 1}번은 다른 셋과 비교하면 블록 하나의 위치가 달라요.`;
  }
  const n = p.mode === 'opposite' ? 0 : p.options.length;
  const list = Array.from({ length: n }, (_, i) => reasonOf(p, i, answer)).filter(Boolean);
  return list.length ? `${list.join('. ')}.` : '';
}

/** 마주 보는 면이 일직선으로 한 칸 건너 있는가 */
export function straightOpposite(p: Extract<SpatialPuzzle, { mode: 'opposite' }>): boolean {
  const frames = fold(p.net)!;
  const o = oppositeOf(frames, p.target);
  const a = p.net[p.target], b = p.net[o];
  const dx = b.x - a.x, dy = b.y - a.y;
  if (!((Math.abs(dx) === 2 && dy === 0) || (Math.abs(dy) === 2 && dx === 0))) return false;
  return p.net.some((c) => c.x === a.x + dx / 2 && c.y === a.y + dy / 2);
}

export function explanationOf(p: SpatialPuzzle, answer: number): string {
  if (p.mode === 'opposite') {
    const frames = fold(p.net)!;
    const o = oppositeOf(frames, p.target);
    const a = glyphName(p.net[p.target].glyph), b = glyphName(p.net[o].glyph);
    return straightOpposite(p)
      ? `${josa(a, '과', '와')} ${josa(b, '은', '는')} 한 칸을 사이에 두고 일직선에 있어서, 접으면 서로 마주 봐요.`
      : `${a} 면을 바닥에 두고 둘레의 면을 차례로 세워 접으면 ${b} 면이 뚜껑 자리에 와서 ${a} 면과 마주 봐요.`;
  }
  const head = p.mode === 'fold'
    ? '전개도에서 맞닿은 변은 접어도 맞닿아요. 각 면의 무늬가 어느 변을 향하는지 따라가 보면'
    : p.mode === 'views'
      ? '위에서 본 모양으로 블록이 있는 칸을, 앞과 오른쪽에서 본 모양으로 줄마다 가장 높은 층을 맞춰 보면'
      : '블록이 이어진 순서와 꺾이는 방향을 따라가 보면';
  if (p.mode === 'odd') return `${head} 셋은 같은 모양이에요. ${reasonsText(p, answer)}`;
  return `${head} ${answer + 1}번만 맞아요. ${reasonsText(p, answer)}`.trim();
}
