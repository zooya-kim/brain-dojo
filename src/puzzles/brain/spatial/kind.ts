/**
 * 공간 지각: 보기 고르기 (답 = 보기 번호). 검증 = 접기·회전 시뮬레이션으로 맞는 보기가 정확히 하나.
 *
 * 등급 (퍼즐 JSON 의 mode 로 결정):
 *   R1 opposite — 전개도에서 기준 면과 마주 보는 면
 *   R2 fold     — 방향 있는 무늬의 전개도 → 정육면체 그림 고르기 (24가지 놓임새와 비교)
 *   R3 rotate/odd — 쌓기나무(5~7개) 회전 동일 판별, 오답은 거울상·블록 하나 이동
 *   R4 views    — 앞·오른쪽·위에서 본 모양(3면도)에 맞는 쌓기 고르기
 * 세부 점수: R1 꺾인 위치일수록, R2 한 면만 어긋난 오답이 많을수록, R3 블록 수·거울상 오답,
 *           R4 두 방향까지 맞는 오답 수가 많을수록 어렵다.
 */
import type { GradeResult, Grader, PuzzleRecord, Round, Validator } from '../../../core/types';
import { answerModel, fixedHints, type AnswerMove, type AnswerState } from '../common/answer';
import type { BrainDef } from '../common/def';
import {
  canonKey, cellsKey, fold, heightCells, mirrorCells, oppositeOf, validViewKeys, viewKey, viewsOf, visibleTris,
} from './cube';
import { glyphName, reasonsText, straightOpposite } from './texts';
import type { Cell3, SpatialPuzzle, SpatialSolution } from './types';
import { josa } from '../../../core/korean';

type Rec = PuzzleRecord<SpatialPuzzle, SpatialSolution>;

/** 그림만 보고 모양을 알 수 있는가: 블록마다 삼각형 조각이 2개(면 하나) 이상 보인다 */
export const polyVisible = (cells: Cell3[]) => visibleTris(cells).per.every((n) => n >= 2);

/** 쌓기 그림: 모든 블록이 조금이라도 보이고, 기둥 꼭대기 윗면이 온전히 보인다 */
export function stackVisible(h: number[], ny: number): boolean {
  const cells = heightCells(h, ny);
  const v = visibleTris(cells);
  return cells.every((c, i) => v.per[i] >= 1 && (c[2] !== h[c[0] * ny + c[1]] - 1 || v.topFull[i]));
}

/** 맞는 보기 번호들 (그림이 성립하지 않으면 null) */
export function correctOptions(p: SpatialPuzzle): number[] | null {
  switch (p.mode) {
    case 'opposite': {
      const frames = fold(p.net);
      if (!frames || p.target < 0 || p.target > 5) return null;
      if (new Set(p.options).size !== p.options.length || p.options.includes(p.target)) return null;
      const o = oppositeOf(frames, p.target);
      return p.options.flatMap((x, i) => (x === o ? [i] : []));
    }
    case 'fold': {
      const valid = validViewKeys(p.net);
      if (!valid.size) return null;
      const keys = p.options.map((v) => viewKey(p.net, v));
      if (new Set(keys).size !== keys.length) return null;
      return keys.flatMap((k, i) => (valid.has(k) ? [i] : []));
    }
    case 'rotate': {
      const all = [p.ref, ...p.options];
      if (!all.every(polyVisible)) return null;
      const pics = all.map(cellsKey);
      if (new Set(pics).size !== pics.length) return null;
      const k = canonKey(p.ref);
      return p.options.flatMap((o, i) => (canonKey(o) === k ? [i] : []));
    }
    case 'odd': {
      if (!p.options.every(polyVisible)) return null;
      const pics = p.options.map(cellsKey);
      if (new Set(pics).size !== pics.length) return null;
      const keys = p.options.map(canonKey);
      return keys.flatMap((k, i) => {
        const others = keys.filter((_, j) => j !== i);
        return others.every((o) => o === others[0]) && others[0] !== k ? [i] : [];
      });
    }
    case 'views': {
      if (!p.options.every((h) => h.length === p.nx * p.ny && stackVisible(h, p.ny))) return null;
      const want = [p.front, p.side, p.top].map((a) => a.join()).join('|');
      const keys = p.options.map((h) => h.join());
      if (new Set(keys).size !== keys.length) return null;
      return p.options.flatMap((h, i) => {
        const v = viewsOf(h, p.nx, p.ny);
        return [v.front, v.side, v.top].map((a) => a.join()).join('|') === want ? [i] : [];
      });
    }
  }
}

const validator: Validator<SpatialPuzzle, SpatialSolution> = {
  countSolutions: (p) => correctOptions(p)?.length ?? 0,
  isSolution: (p, s) => {
    const c = correctOptions(p);
    return !!c && c.length === 1 && c[0] === s;
  },
};

const TIER: Record<SpatialPuzzle['mode'], Round> = { opposite: 1, fold: 2, rotate: 3, odd: 3, views: 4 };

export function gradeSpatial(p: SpatialPuzzle): GradeResult | null {
  const c = correctOptions(p);
  if (!c || c.length !== 1) return null;
  const ans = c[0];
  let score = 0;
  const counts: Record<string, number> = {};
  if (p.mode === 'opposite') {
    const straight = straightOpposite(p);
    counts.straight = straight ? 1 : 0;
    const frames = fold(p.net)!;
    const o = p.net[oppositeOf(frames, p.target)], t = p.net[p.target];
    score = (straight ? 0 : 3) + Math.abs(o.x - t.x) + Math.abs(o.y - t.y);
  } else if (p.mode === 'fold') {
    // 정답 그림과 두 면까지 같은(한 면만 어긋난) 오답 수
    const valid = [...validViewKeys(p.net)].map((k) => k.split(' | '));
    let near = 0;
    p.options.forEach((v, i) => {
      if (i === ans) return;
      const parts = viewKey(p.net, v).split(' | ');
      const best = Math.max(...valid.map((vk) => vk.filter((x, j) => x === parts[j]).length));
      if (best >= 2) near++;
    });
    counts.near = near;
    score = near;
  } else if (p.mode === 'rotate' || p.mode === 'odd') {
    const ref = p.mode === 'rotate' ? p.ref : p.options[(ans + 1) % p.options.length];
    const mk = canonKey(mirrorCells(ref));
    const mirrors = p.options.filter((o, i) => i !== ans && canonKey(o) === mk).length
      + (p.mode === 'odd' && canonKey(p.options[ans]) === mk ? 1 : 0);
    counts.cubes = ref.length;
    counts.mirror = mirrors;
    score = ref.length + 3 * mirrors + (p.mode === 'odd' ? 1 : 0);
  } else {
    let near = 0;
    p.options.forEach((h, i) => {
      if (i === ans) return;
      const v = viewsOf(h, p.nx, p.ny);
      const same = [v.front.join() === p.front.join(), v.side.join() === p.side.join(), v.top.join() === p.top.join()].filter(Boolean).length;
      if (same >= 2) near++;
    });
    const cubes = p.options[ans].reduce((a, b) => a + b, 0);
    counts.near = near;
    counts.cubes = cubes;
    score = near * 3 + cubes / 4;
  }
  return { tier: TIER[p.mode], hardest: p.mode, techniqueCounts: counts, score: Math.round(score * 100) / 100 };
}

const grader: Grader<SpatialPuzzle> = { grade: gradeSpatial };

const answerOf = (rec: Rec) => (typeof rec.solution === 'number' ? rec.solution : (correctOptions(rec.puzzle)?.[0] ?? 0));

const hints = fixedHints<SpatialPuzzle, SpatialSolution, AnswerState, AnswerMove>((rec: Rec) => {
  const p = rec.puzzle;
  const ans = answerOf(rec);
  const apply: AnswerMove = { t: 'answer', value: String(ans) };
  const pick = `정답은 **${ans + 1}번**이에요.`;
  switch (p.mode) {
    case 'opposite': {
      const name = glyphName(p.net[p.target].glyph);
      const opp = oppositeOf(fold(p.net)!, p.target);
      return {
        l1: `${name} 면에서 한 칸 건너뛴 곳에 있는 면들을 살펴보세요.`,
        l2: '한 줄로 이어진 세 칸에서는 양 끝 면이 서로 마주 봐요. 줄이 꺾여 있으면 기준 면을 바닥에 두고 둘레 면을 하나씩 세워 보세요.',
        l3: `${josa(name, '과', '와')} 마주 보는 면은 ${glyphName(p.net[opp].glyph)} 면이에요. ${pick}`,
        apply,
        mark1: { cells: [p.target] },
        mark2: { cells: [p.target] },
        mark3: { cells: [p.target, opp] },
      };
    }
    case 'fold':
      return {
        l1: '보기마다 보이는 세 면이 전개도에서 서로 붙어 있는지, 무늬가 어느 변을 향하는지 비교해 보세요.',
        l2: '전개도에서 맞닿은 두 면은 접어도 같은 변으로 맞닿아요. 한 면을 기준으로 정하고, 이웃 면 무늬의 위·아래가 그 변을 향하는지 확인하세요. 한 칸 건너 있는 면끼리는 함께 보일 수 없어요.',
        l3: `${reasonsText(p, ans)} ${pick}`,
        apply,
      };
    case 'rotate':
    case 'odd':
      return {
        l1: '가장 길게 이어진 줄을 찾고, 그 줄의 끝에 붙은 블록이 어느 쪽으로 꺾이는지 보세요.',
        l2: '돌려도 블록끼리 붙은 관계와 꺾이는 방향은 그대로예요. 거울에 비친 모양(좌우가 바뀐 모양)은 돌려서는 만들 수 없어요.',
        l3: `${reasonsText(p, ans)} ${pick}`,
        apply,
      };
    case 'views':
      return {
        l1: '위에서 본 모양부터 맞춰 보세요.',
        l2: '위에서 본 모양으로 블록이 놓인 칸을, 앞과 오른쪽에서 본 모양으로 줄마다 가장 높은 층을 확인해요.',
        l3: `${reasonsText(p, ans)} ${pick}`,
        apply,
      };
  }
});

export const def: BrainDef = {
  type: 'spatial',
  nameKo: '공간 지각',
  rulesKo: [
    '전개도를 접거나 쌓기나무를 머릿속으로 돌려 보고, 맞는 보기를 고릅니다.',
    '전개도는 바깥쪽에서 본 그림이에요. 정육면체 그림은 위, 왼쪽 앞, 오른쪽 앞의 세 면이 보여요.',
    '쌓기나무 그림에서 ‘앞’은 왼쪽 아래를 향한 면 쪽, ‘오른쪽’은 오른쪽 아래를 향한 면 쪽이에요.',
    '보기를 고른 뒤 ‘정답 확인’을 누르세요. 틀리면 감점돼요.',
  ],
  validator,
  grader,
  model: answerModel<SpatialPuzzle, SpatialSolution>({
    isCorrect: (rec: Rec, v) => v.trim() !== '' && Number(v) === answerOf(rec),
    solvedValue: (rec: Rec) => String(answerOf(rec)),
  }),
  hints,
  autoCheck: false,
};

