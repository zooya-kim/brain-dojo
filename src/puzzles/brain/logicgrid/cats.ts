/** 논리 그리드 항목 정의: 값 목록과 문장 틀 (조사는 core/korean 으로) */
import { josa } from '../../../core/korean';
import type { Clue, Ent, LogicGridPuzzle } from './types';

const NUM = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱'];

export interface OrderedDef {
  /** n개의 값 (작은 것부터) */
  make(n: number, start: number): string[];
  /** 첫 값의 범위 [최소, 최대] (나이처럼 시작이 바뀌는 항목) */
  startRange: [number, number];
  /** x 가 y 보다 크다 (x, y 는 대상 이름 구) */
  more(x: string, y: string): string;
  adj(x: string, y: string): string;
  /** x = y + d. 없으면 gap 단서를 만들지 않는다 */
  gap?(x: string, y: string, d: number): string;
}

export interface CatDef {
  id: string;
  /** 표 머리 (짧게) */
  head: string;
  /** 도입 문장에 쓰는 이름 */
  long: string;
  pool?: string[];
  ordered?: OrderedDef;
  /** 그 값을 가진 사람 (명사구) */
  who(v: string): string;
  /** 서술: …예요 / …해요 */
  is(v: string): string;
  not(v: string): string;
  /** …이거나 / …하거나 */
  or(v: string): string;
  /** 같은 항목 두 값 중 하나: '사과나 배를 좋아해요' */
  or2(v1: string, v2: string): string;
}

const obj = (v: string) => josa(v, '을', '를');

const likeCat = (id: string, head: string, long: string, pool: string[]): CatDef => ({
  id, head, long, pool,
  who: (v) => `${obj(v)} 좋아하는 사람`,
  is: (v) => `${obj(v)} 좋아해요`,
  not: (v) => `${obj(v)} 좋아하지 않아요`,
  or: (v) => `${obj(v)} 좋아하거나`,
  or2: (a, b) => `${josa(a, '이나', '나')} ${obj(b)} 좋아해요`,
});

/** "취미가 독서인 사람" 꼴 */
const topicCat = (id: string, head: string, long: string, topic: string, pool: string[]): CatDef => ({
  id, head, long, pool,
  who: (v) => `${topic} ${v}인 사람`,
  is: (v) => `${topic} ${josa(v, '이에요', '예요')}`,
  not: (v) => `${topic} ${josa(v, '이', '가')} 아니에요`,
  or: (v) => `${topic} ${v}이거나`,
  or2: (a, b) => `${topic} ${a}이거나 ${josa(b, '이에요', '예요')}`,
});

export const CATS: CatDef[] = [
  {
    id: 'person', head: '이름', long: '이름',
    who: (v) => v,
    is: (v) => josa(v, '이에요', '예요'),
    not: (v) => `${josa(v, '이', '가')} 아니에요`,
    or: (v) => `${v}이거나`,
    or2: (a, b) => `${a}이거나 ${josa(b, '이에요', '예요')}`,
  },
  {
    id: 'job', head: '직업', long: '직업',
    pool: ['교사', '의사', '요리사', '화가', '기자', '경찰관', '가수', '작가', '약사', '변호사', '사진가', '소방관', '간호사', '건축가'],
    who: (v) => v,
    is: (v) => josa(v, '이에요', '예요'),
    not: (v) => `${josa(v, '이', '가')} 아니에요`,
    or: (v) => `${v}이거나`,
    or2: (a, b) => `${a}이거나 ${josa(b, '이에요', '예요')}`,
  },
  likeCat('fruit', '과일', '좋아하는 과일', ['사과', '배', '포도', '귤', '수박', '딸기', '복숭아', '바나나', '키위', '망고', '자두', '체리']),
  {
    id: 'pet', head: '반려동물', long: '키우는 반려동물',
    pool: ['고양이', '강아지', '햄스터', '앵무새', '거북이', '금붕어', '토끼', '고슴도치', '도마뱀'],
    who: (v) => `${obj(v)} 키우는 사람`,
    is: (v) => `${obj(v)} 키워요`,
    not: (v) => `${obj(v)} 키우지 않아요`,
    or: (v) => `${obj(v)} 키우거나`,
    or2: (a, b) => `${josa(a, '이나', '나')} ${obj(b)} 키워요`,
  },
  {
    id: 'drink', head: '음료', long: '즐겨 마시는 음료',
    pool: ['커피', '녹차', '우유', '주스', '콜라', '코코아', '홍차', '식혜'],
    who: (v) => `${obj(v)} 즐겨 마시는 사람`,
    is: (v) => `${obj(v)} 즐겨 마셔요`,
    not: (v) => `${obj(v)} 즐겨 마시지 않아요`,
    or: (v) => `${obj(v)} 즐겨 마시거나`,
    or2: (a, b) => `${josa(a, '이나', '나')} ${obj(b)} 즐겨 마셔요`,
  },
  topicCat('hobby', '취미', '취미', '취미가', ['등산', '요리', '독서', '낚시', '수영', '바둑', '사진', '노래', '뜨개질', '그림']),
  likeCat('color', '색', '좋아하는 색', ['빨간색', '파란색', '노란색', '초록색', '보라색', '하얀색', '검은색', '주황색']),
  topicCat('city', '고향', '고향', '고향이', ['부산', '대구', '광주', '대전', '인천', '울산', '제주', '강릉', '전주', '춘천']),
  likeCat('sport', '운동', '좋아하는 운동', ['축구', '야구', '농구', '배구', '테니스', '탁구', '배드민턴', '볼링']),
  {
    id: 'lunch', head: '점심', long: '점심 메뉴',
    pool: ['김밥', '라면', '비빔밥', '짜장면', '떡볶이', '냉면', '칼국수', '돈가스'],
    who: (v) => `점심으로 ${obj(v)} 먹은 사람`,
    is: (v) => `점심으로 ${obj(v)} 먹었어요`,
    not: (v) => `점심으로 ${obj(v)} 먹지 않았어요`,
    or: (v) => `점심으로 ${obj(v)} 먹었거나`,
    or2: (a, b) => `점심으로 ${josa(a, '이나', '나')} ${obj(b)} 먹었어요`,
  },
  {
    id: 'instrument', head: '악기', long: '연주하는 악기',
    pool: ['피아노', '기타', '바이올린', '드럼', '플루트', '첼로', '하모니카', '우쿨렐레'],
    who: (v) => `${obj(v)} 연주하는 사람`,
    is: (v) => `${obj(v)} 연주해요`,
    not: (v) => `${obj(v)} 연주하지 않아요`,
    or: (v) => `${obj(v)} 연주하거나`,
    or2: (a, b) => `${josa(a, '이나', '나')} ${obj(b)} 연주해요`,
  },
  // ── 순서 항목 ──
  {
    id: 'floor', head: '층', long: '사는 층',
    ordered: {
      make: (n) => Array.from({ length: n }, (_, i) => `${i + 1}층`),
      startRange: [1, 1],
      more: (x, y) => `${josa(x, '은', '는')} ${y}보다 높은 층에 살아요`,
      adj: (x, y) => `${josa(x, '과', '와')} ${josa(y, '은', '는')} 바로 위아래 층에 살아요`,
      gap: (x, y, d) => `${josa(x, '은', '는')} ${y}보다 정확히 ${NUM[d]} 층 위에 살아요`,
    },
    who: (v) => `${v}에 사는 사람`,
    is: (v) => `${v}에 살아요`,
    not: (v) => `${v}에 살지 않아요`,
    or: (v) => `${v}에 살거나`,
    or2: (a, b) => `${josa(a, '이나', '나')} ${b}에 살아요`,
  },
  {
    id: 'age', head: '나이', long: '나이',
    ordered: {
      make: (n, s) => Array.from({ length: n }, (_, i) => `${s + i}살`),
      startRange: [20, 34],
      more: (x, y) => `${josa(x, '은', '는')} ${y}보다 나이가 많아요`,
      adj: (x, y) => `${josa(x, '과', '와')} ${josa(y, '은', '는')} 나이가 한 살 차이예요`,
      gap: (x, y, d) => `${josa(x, '은', '는')} ${y}보다 정확히 ${NUM[d]} 살 많아요`,
    },
    who: (v) => `${v}인 사람`,
    is: (v) => `${v}이에요`,
    not: (v) => `${v}이 아니에요`,
    or: (v) => `${v}이거나`,
    or2: (a, b) => `${a}이거나 ${b}이에요`,
  },
  {
    id: 'race', head: '순위', long: '달리기 순위',
    ordered: {
      make: (n) => Array.from({ length: n }, (_, i) => `${i + 1}등`),
      startRange: [1, 1],
      more: (x, y) => `${josa(x, '은', '는')} ${y}보다 늦게 들어왔어요`,
      adj: (x, y) => `${josa(x, '과', '와')} ${josa(y, '은', '는')} 바로 앞뒤로 들어왔어요`,
    },
    who: (v) => `${obj(v)} 한 사람`,
    is: (v) => `${obj(v)} 했어요`,
    not: (v) => `${obj(v)} 하지 않았어요`,
    or: (v) => `${obj(v)} 했거나`,
    or2: (a, b) => `${josa(a, '이나', '나')} ${obj(b)} 했어요`,
  },
];

export const catDef = (id: string) => CATS.find((c) => c.id === id)!;
export const NOMINAL = CATS.filter((c) => c.pool && c.id !== 'person').map((c) => c.id);
export const ORDERED = CATS.filter((c) => c.ordered).map((c) => c.id);

// ── 문장 ─────────────────────────────────────────
const val = (p: LogicGridPuzzle, e: Ent) => p.cats[e[0]].values[e[1]];
export const whoOf = (p: LogicGridPuzzle, e: Ent) => catDef(p.cats[e[0]].id).who(val(p, e));
const isOf = (p: LogicGridPuzzle, e: Ent) => catDef(p.cats[e[0]].id).is(val(p, e));
const notOf = (p: LogicGridPuzzle, e: Ent) => catDef(p.cats[e[0]].id).not(val(p, e));
const orOf = (p: LogicGridPuzzle, e: Ent) => catDef(p.cats[e[0]].id).or(val(p, e));
const topic = (p: LogicGridPuzzle, e: Ent) => josa(whoOf(p, e), '은', '는');

export function clueText(p: LogicGridPuzzle, c: Clue): string {
  switch (c.k) {
    case 'is':
    case 'not': {
      // 사람이 있으면 사람을 주어로
      const [s, o] = c.b[0] === 0 && c.a[0] !== 0 ? [c.b, c.a] : [c.a, c.b];
      return `${topic(p, s)} ${c.k === 'is' ? isOf(p, o) : notOf(p, o)}.`;
    }
    case 'or':
      if (c.b[0] === c.c[0]) return `${topic(p, c.a)} ${catDef(p.cats[c.b[0]].id).or2(val(p, c.b), val(p, c.c))}.`;
      return `${topic(p, c.a)} ${orOf(p, c.b)} ${isOf(p, c.c)}.`;
    case 'more': return `${catDef(p.cats[c.o].id).ordered!.more(whoOf(p, c.a), whoOf(p, c.b))}.`;
    case 'adj': return `${catDef(p.cats[c.o].id).ordered!.adj(whoOf(p, c.a), whoOf(p, c.b))}.`;
    case 'gap': return `${catDef(p.cats[c.o].id).ordered!.gap!(whoOf(p, c.a), whoOf(p, c.b), c.d)}.`;
  }
}

/** 단서 중 '이거나'가 들어간 것이 있으면 규칙 설명에 쓴다 */
export const isOrderClue = (c: Clue) => c.k === 'more' || c.k === 'adj' || c.k === 'gap';
