/**
 * 논리 그리드 생성: 무작위 정답 → 참인 단서를 해가 하나가 될 때까지 추가 → 필요 없는 단서를 하나씩 제거(최소화)
 * → 등급이 라운드와 맞으면 채택.
 */
import { josa } from '../../../core/korean';
import type { Rng } from '../../../core/rng';
import type { Maker, Round } from '../../../core/types';
import { catDef, clueText, NOMINAL, ORDERED } from './cats';
import { gradeLogicGrid } from './kind';
import { countSolutions, initGrid, run } from './logic';
import type { Clue, Ent, LGCat, LogicGridPuzzle } from './types';

const PEOPLE = [
  '민준', '서연', '지호', '하윤', '도윤', '수아', '예준', '지우', '시우', '하은', '은우', '서윤', '유진', '태희',
  '동현', '보람', '한결', '다온', '나래', '승우', '가람', '소율', '현우', '채원', '준서', '연우', '세아', '진혁',
  '윤서', '규리', '정민', '혜린', '석진', '다인', '우빈', '아린', '재희', '은비',
];
const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱'];

type CK = 'dIs' | 'dNot' | 'iIs' | 'iNot' | 'or' | 'more' | 'adj' | 'gap';
const WEIGHTS: Record<Round, Partial<Record<CK, number>>> = {
  1: { dIs: 2, dNot: 4 },
  2: { dIs: 1, dNot: 2, iIs: 3, iNot: 2, or: 2 },
  3: { dIs: 1, dNot: 2, iIs: 2, iNot: 1, or: 1, more: 3, adj: 2, gap: 1 },
  4: { dIs: 1, dNot: 2, iIs: 2, iNot: 2, or: 2, more: 2, adj: 2, gap: 1 },
};

function pickWeighted(rng: Rng, w: Partial<Record<CK, number>>): CK {
  const entries = Object.entries(w) as [CK, number][];
  let r = rng.next() * entries.reduce((s, [, x]) => s + x, 0);
  for (const [k, x] of entries) {
    r -= x;
    if (r < 0) return k;
  }
  return entries[0][0];
}

/** A[i][c] = i번 사람의 항목 c 값 (c=0 은 i) */
function randClue(rng: Rng, kind: CK, A: number[][], cats: LGCat[]): Clue | null {
  const n = A.length, K = cats.length;
  const ordIdx = cats.map((c, i) => (catDef(c.id).ordered ? i : -1)).filter((i) => i >= 0);
  const attr = () => 1 + rng.int(K - 1);
  const ent = (i: number, c: number): Ent => [c, A[i][c]];
  const two = () => {
    const i = rng.int(n);
    let j = rng.int(n - 1);
    if (j >= i) j++;
    return [i, j];
  };
  switch (kind) {
    case 'dIs': {
      const i = rng.int(n), c = attr();
      return { k: 'is', a: [0, i], b: ent(i, c) };
    }
    case 'dNot': {
      const [i, j] = two();
      return { k: 'not', a: [0, i], b: ent(j, attr()) };
    }
    case 'iIs': {
      const i = rng.int(n), c1 = attr();
      const c2 = attr();
      if (c2 === c1) return null;
      return { k: 'is', a: ent(i, c1), b: ent(i, c2) };
    }
    case 'iNot': {
      const [i, j] = two();
      const c1 = attr(), c2 = attr();
      if (c1 === c2) return null;
      return { k: 'not', a: ent(i, c1), b: ent(j, c2) };
    }
    case 'or': {
      const [i, j] = two();
      const ca = rng.int(K), cb = attr(), cc = attr();
      if (ca === cb || ca === cc) return null;
      const t = ent(i, cb), f = ent(j, cc);
      return rng.next() < 0.5 ? { k: 'or', a: ent(i, ca), b: t, c: f } : { k: 'or', a: ent(i, ca), b: f, c: t };
    }
    default: {
      if (!ordIdx.length) return null;
      const o = rng.pick(ordIdx);
      let [i, j] = two();
      if (A[i][o] < A[j][o]) [i, j] = [j, i];
      const others = Array.from({ length: K }, (_, c) => c).filter((c) => c !== o);
      const a = ent(i, rng.pick(others)), b = ent(j, rng.pick(others));
      const d = A[i][o] - A[j][o];
      if (kind === 'more') return { k: 'more', a, b, o };
      if (kind === 'adj') return d === 1 ? (rng.next() < 0.5 ? { k: 'adj', a, b, o } : { k: 'adj', a: b, b: a, o }) : null;
      if (!catDef(cats[o].id).ordered!.gap) return null;
      return d >= 1 && d <= 3 ? { k: 'gap', a, b, o, d } : null;
    }
  }
}

export const make: Maker = (round, rng) => {
  const n = round <= 2 ? 5 : 6;
  const K = round <= 3 ? 4 : 5;
  const nOrd = round <= 2 ? 0 : round === 3 ? 1 : rng.next() < 0.3 ? 2 : 1;
  const ids = [...rng.shuffle(NOMINAL.slice()).slice(0, K - 1 - nOrd), ...rng.shuffle(ORDERED.slice()).slice(0, nOrd)];
  rng.shuffle(ids);
  const cats: LGCat[] = [{ id: 'person', values: rng.shuffle(PEOPLE.slice()).slice(0, n) }];
  for (const id of ids) {
    const d = catDef(id);
    if (d.ordered) {
      const [lo, hi] = d.ordered.startRange;
      cats.push({ id, values: d.ordered.make(n, lo + rng.int(hi - lo + 1)) });
    } else {
      const pool = d.pool!;
      const pick = new Set(rng.shuffle(pool.map((_, i) => i)).slice(0, n));
      cats.push({ id, values: pool.filter((_, i) => pick.has(i)) });
    }
  }
  // 정답
  const perms = cats.map((_, c) => (c === 0 ? Array.from({ length: n }, (_, i) => i) : rng.shuffle(Array.from({ length: n }, (_, i) => i))));
  const A = Array.from({ length: n }, (_, i) => cats.map((_, c) => perms[c][i]));

  const longs = ids.map((id) => catDef(id).long);
  const opener = rng.pick(['동네 친구', '같은 동아리 회원', '한 회사 동료', '여행 모임 사람', '같은 반 친구']);
  const intro = `${opener} ${NUM[n]} 명이 있어요. 사람마다 ${longs.slice(0, -1).join(', ')}, ${josa(longs[longs.length - 1], '이', '가')} 모두 달라요. 단서를 보고 표를 채우세요.`;
  const p: LogicGridPuzzle = { intro, cats, clues: [] };

  // 해가 하나가 될 때까지 단서 추가
  const seen = new Set<string>();
  let unique = false;
  for (let t = 0; t < 400 && p.clues.length < 40; t++) {
    const cl = randClue(rng, pickWeighted(rng, WEIGHTS[round]), A, cats);
    if (!cl) continue;
    const key = JSON.stringify(cl);
    if (seen.has(key)) continue;
    seen.add(key);
    p.clues.push(cl);
    if (p.clues.length >= 4 && countSolutions(p, 2) === 1) {
      unique = true;
      break;
    }
  }
  if (!unique) return null;
  // 최소화
  const order = rng.shuffle(p.clues.slice());
  for (const cl of order) {
    const rest = p.clues.filter((x) => x !== cl);
    if (countSolutions({ ...p, clues: rest }, 2) === 1) p.clues = rest;
  }
  rng.shuffle(p.clues);
  const grade = gradeLogicGrid(p);
  if (!grade || grade.tier !== round) return null;
  // 경우 나누기가 너무 많으면 사람이 풀기 버겁다
  if ((grade.techniqueCounts.case ?? 0) > 6) return null;

  const solution = A.map((r) => r.slice(1));
  // 해설
  const tr = run(p, initGrid(p), { maxTech: 'case', trace: true });
  const keyClues = [...new Set(tr.steps.filter((s) => s.tech === grade.hardest && s.clue >= 0).map((s) => s.clue))].slice(0, 3);
  const caseStep = tr.steps.find((s) => s.tech === 'case');
  let explanation: string;
  if (grade.hardest === 'case' && caseStep?.assume) {
    const a = caseStep.assume;
    explanation = `연결 단서만으로 막히는 곳이 있어요. ${cats[0].values[a.i]}의 ${josa(catDef(cats[a.c].id).head, '이', '가')} ${josa(cats[a.c].values[a.v], '이라고', '라고')} 가정하면 ${a.contraClue >= 0 ? `단서 ${a.contraClue + 1}번과` : '다른 칸과'} 모순이 생기는 것이 실마리예요.`;
  } else if (grade.hardest === 'link') {
    const first = keyClues[0];
    explanation = `사람이 직접 나오는 단서로 시작한 뒤, 단서 ${keyClues.map((x) => x + 1).join(', ')}번처럼 바로 칸을 채울 수 없는 단서를 이미 알아낸 칸과 연결하는 것이 핵심이에요. 예: “${clueText(p, p.clues[first])}”`;
  } else {
    explanation = '사람이 직접 나오는 단서로 칸을 채우고, 한 사람에게 값은 하나·한 값은 한 사람이라는 소거를 반복하면 풀려요.';
  }
  return { puzzle: p, solution, grade, explanation, meta: { source: 'generated', note: ids.join('/') } };
};
