/**
 * 참말·거짓말 생성: 정답 배정을 먼저 정하고, 사람마다 (그 배정에서) 자기 편에 맞는 말을 지어 붙인다.
 * 진리표가 하나로 좁혀질 때까지 몇 사람의 말을 바꿔 보고, 등급이 라운드와 맞으면 채택.
 */
import { josa } from '../../../core/korean';
import type { Maker, Round } from '../../../core/types';
import type { Rng } from '../../../core/rng';
import { consistentAssignments, evalStmt, isNested, solve } from './logic';
import { explainStep, gradeLiars } from './kind';
import type { LiarsPuzzle, Stmt } from './types';

const PEOPLE = [
  '민준', '서연', '지호', '하윤', '도윤', '수아', '예준', '지우', '시우', '하은', '은우', '서윤', '유진', '태희',
  '동현', '보람', '한결', '다온', '나래', '승우', '가람', '소율', '현우', '채원', '준서', '연우', '세아', '진혁',
  '윤서', '규리', '정민', '혜린', '석진', '다인', '우빈', '이안', '로운', '아린',
];
const FULL_NAMES = [
  '김하늘', '이도현', '박서진', '최윤아', '정다은', '강민호', '조은비', '윤재희', '오세린', '서준영', '신예린', '권태오',
  '황보람', '임채윤', '한도경', '송지안',
];
const ANIMALS = ['여우', '토끼', '너구리', '다람쥐', '고슴도치', '부엉이', '수달', '두더지', '사슴', '오소리', '족제비', '반달곰', '청설모', '산양'];
const ROLES = ['집사', '정원사', '요리사', '운전기사', '가정교사', '사서', '화가', '의사', '조카', '변호사', '비서', '손님'];

const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱'];

interface Cast {
  pool: string[];
  unit: '명' | '마리';
  intro: (n: string) => string;
}
const CASTS: Cast[] = [
  { pool: PEOPLE, unit: '명', intro: (n) => `어느 섬마을에서 주민 ${n}을 만났어요. 모두 한마디씩 했어요.` },
  { pool: PEOPLE, unit: '명', intro: (n) => `보드게임 동아리 회원 ${n}이 모여 서로에 대해 한마디씩 했어요.` },
  { pool: FULL_NAMES, unit: '명', intro: (n) => `보석 도난 사건의 증인 ${n}이 진술했어요.` },
  { pool: FULL_NAMES, unit: '명', intro: (n) => `수학여행 첫날 밤, 같은 방 친구 ${n}이 한마디씩 했어요.` },
  { pool: ANIMALS, unit: '마리', intro: (n) => `숲속 동물 ${n}가 모닥불 앞에서 한마디씩 했어요.` },
  { pool: ROLES, unit: '명', intro: (n) => `오래된 저택에 모인 ${n}이 한마디씩 했어요.` },
];

function pair(rng: Rng, n: number, speaker: number, allowSelf: boolean): [number, number] {
  const pool = Array.from({ length: n }, (_, i) => i).filter((i) => allowSelf || i !== speaker);
  rng.shuffle(pool);
  return [pool[0], pool[1]];
}
function other(rng: Rng, n: number, speaker: number): number {
  let x = rng.int(n - 1);
  if (x >= speaker) x++;
  return x;
}

type Kind = 'is' | 'same' | 'diff' | 'one' | 'both' | 'some' | 'count' | 'ifSimple' | 'ifNested';

function atom(rng: Rng, kind: Exclude<Kind, 'ifSimple' | 'ifNested'>, n: number, speaker: number, selfOk: boolean): Stmt {
  switch (kind) {
    case 'is': return { k: 'is', p: other(rng, n, speaker), honest: rng.next() < 0.5 };
    case 'count': {
      const op = rng.pick(['eq', 'ge', 'le'] as const);
      const lo = op === 'le' ? 1 : 2;
      const hi = op === 'ge' ? n - 2 : n - 2;
      return { k: 'count', op, n: lo + rng.int(Math.max(1, hi - lo + 1)) };
    }
    default: {
      const [a, b] = pair(rng, n, speaker, selfOk && rng.next() < 0.25);
      if (kind === 'both' || kind === 'some') return { k: kind, a, b, honest: rng.next() < 0.5 };
      return { k: kind, a, b };
    }
  }
}

function randStmt(rng: Rng, kind: Kind, n: number, speaker: number, round: Round): Stmt {
  const selfOk = round >= 3;
  if (kind === 'ifSimple') {
    const x = rng.next() < 0.25 ? speaker : other(rng, n, speaker);
    let y = other(rng, n, speaker);
    while (y === x) y = other(rng, n, speaker);
    return { k: 'if', c: { k: 'is', p: x, honest: rng.next() < 0.5 }, t: { k: 'is', p: y, honest: rng.next() < 0.5 } };
  }
  if (kind === 'ifNested') {
    const ck = rng.pick(['is', 'same', 'diff', 'both', 'some', 'count'] as const);
    const tk = ck === 'is' ? rng.pick(['same', 'diff', 'both', 'some', 'count'] as const) : rng.pick(['is', 'is', 'same', 'diff', 'both'] as const);
    const c = atom(rng, ck, n, speaker, true);
    const t = atom(rng, tk, n, speaker, false);
    return { k: 'if', c, t };
  }
  return atom(rng, kind, n, speaker, selfOk);
}

const KINDS: Record<Round, Kind[]> = {
  1: ['is', 'is', 'is', 'same', 'diff', 'one', 'both', 'some'],
  2: ['is', 'is', 'same', 'diff', 'one', 'both', 'some', 'ifSimple'],
  3: ['is', 'is', 'same', 'diff', 'one', 'both', 'some', 'count', 'count', 'ifSimple'],
  4: ['is', 'is', 'same', 'diff', 'one', 'both', 'some', 'count', 'ifSimple', 'ifNested'],
};

/** 정답 배정 h 에서 speaker 의 편(참/거짓)에 맞는 말 */
function fitting(rng: Rng, kind: Kind, n: number, speaker: number, h: number, round: Round): Stmt | null {
  const want = ((h >> speaker) & 1) === 1;
  for (let t = 0; t < 30; t++) {
    const s = randStmt(rng, kind, n, speaker, round);
    if (s.k === 'if' && s.c.k === 'is' && s.c.p === speaker && s.t.k === 'is' && s.t.p === speaker) continue;
    if (evalStmt(s, h, n) === want) return s;
  }
  return null;
}

export const make: Maker = (round, rng) => {
  const n = [5, 6, 7, 7][round - 1];
  const cast = rng.pick(CASTS);
  const names = rng.shuffle(cast.pool.slice()).slice(0, n);
  // 정답: 거짓말쟁이 2 ~ n-2 명
  let h = 0;
  for (;;) {
    h = rng.int(1 << n);
    let liars = 0;
    for (let i = 0; i < n; i++) if (!((h >> i) & 1)) liars++;
    if (liars >= 2 && liars <= n - 2) break;
  }
  let liars = 0;
  for (let i = 0; i < n; i++) if (!((h >> i) & 1)) liars++;

  const kinds = KINDS[round];
  const forced = new Map<number, Kind>();
  if (round === 2) forced.set(rng.int(n), 'ifSimple');
  if (round === 4) {
    forced.set(rng.int(n), 'ifNested');
    if (rng.next() < 0.5) forced.set(rng.int(n), 'ifNested');
  }
  const stmts: Stmt[] = [];
  for (let i = 0; i < n; i++) {
    const s = fitting(rng, forced.get(i) ?? rng.pick(kinds), n, i, h, round);
    if (!s) return null;
    stmts.push(s);
  }
  const intro = `${cast.intro(`${NUM[n]} ${cast.unit}`)} 각자는 참말쟁이 아니면 거짓말쟁이예요.${
    round <= 2 ? ` 이 중 거짓말쟁이는 정확히 ${NUM[liars]} ${josa(cast.unit, '이에요', '예요')}.` : ' 거짓말쟁이가 몇인지는 알려 주지 않았어요.'}`;
  const puzzle: LiarsPuzzle = { names, unit: cast.unit, intro, stmts, liars: round <= 2 ? liars : null };

  // 해가 하나가 될 때까지 몇 사람의 말을 바꿔 본다
  for (let t = 0; t < 60; t++) {
    const sols = consistentAssignments(puzzle, 3);
    if (sols.length === 1) break;
    if (t === 59) return null;
    const free = Array.from({ length: n }, (_, i) => i).filter((i) => !forced.has(i));
    const j = rng.pick(free);
    const s = fitting(rng, rng.pick(kinds), n, j, h, round);
    if (s) stmts[j] = s;
  }
  if (round === 4 && !stmts.some(isNested)) return null;
  if (new Set(stmts.map((s) => JSON.stringify(s))).size < n) return null; // 똑같은 말을 한 사람이 둘이면 버린다
  const grade = gradeLiars(puzzle);
  if (!grade || grade.tier !== round) return null;

  const solution = names.map((_, i) => ((h >> i) & 1) === 1);
  const honest = names.filter((_, i) => solution[i]);
  const liarNames = names.filter((_, i) => !solution[i]);
  const list = (xs: string[]) => xs.join('·');
  let explanation = `참말쟁이는 ${list(honest)}, 거짓말쟁이는 ${josa(list(liarNames), '이에요', '예요')}.`;
  // 핵심 한 수: 처음 나오는 경우 나누기
  const r = solve(puzzle);
  const key = r.steps.findIndex((s) => s.tech === 'case1' || s.tech === 'case2');
  if (key >= 0) {
    let k = { hm: 0, lm: 0 };
    for (const s of r.steps.slice(0, key)) k = s.val ? { hm: k.hm | (1 << s.who), lm: k.lm } : { hm: k.hm, lm: k.lm | (1 << s.who) };
    explanation += ` 실마리: ${explainStep(puzzle, r.steps[key], k)}`;
  }
  return { puzzle, solution, grade, explanation, meta: { source: 'generated', note: `liars=${liars}` } };
};
