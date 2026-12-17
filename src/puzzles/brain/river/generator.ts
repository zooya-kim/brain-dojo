/**
 * 강 건너기 생성: 주제별로 등장인물·갈등 관계·정원·무게·시간을 무작위로 정한 뒤
 * 다익스트라로 최솟값을 구해 제한으로 삼고, 등급이 라운드와 맞는 것만 남긴다.
 */
import { josa } from '../../../core/korean';
import type { Rng } from '../../../core/rng';
import type { Maker, PuzzleRecord, Round } from '../../../core/types';
import { gradeRiver } from './kind';
import { countWord, crossCost, groupText, optimum } from './logic';
import type { Conflict, RiverEntity, RiverPuzzle } from './types';

interface Draft {
  theme: string;
  kind: 'boat' | 'bridge';
  title: string;
  vessel?: string;
  intro: string;
  entities: RiverEntity[];
  capacity: number;
  maxWeight?: number;
  conflicts?: Conflict[];
  outnumber?: RiverPuzzle['outnumber'];
  ruleLines: string[];
}

const step = (rng: Rng, lo: number, hi: number, by: number) => lo + by * rng.int(Math.floor((hi - lo) / by) + 1);
const pickN = <T,>(rng: Rng, arr: readonly T[], n: number) => rng.shuffle(arr.slice()).slice(0, n);
const listKo = (names: string[]) => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')}, ${names[names.length - 1]}`);

// ── 지키는 이 하나 + 서로 다투는 것들 (농부형) ─────────────
const FARMS = [
  {
    id: 'zoo', title: '사육사와 동물들', guard: '사육사',
    pool: ['사자', '염소', '늑대', '토끼', '여우', '닭', '곰', '사슴', '하이에나', '얼룩말', '펭귄', '악어'],
    intro: '사육사가 동물들을 배에 태워 강 건너 새 우리로 옮기려 해요.',
    line: (a: string, b: string) => `사육사가 없으면 ${josa(a, '과', '와')} ${josa(b, '이', '가')} 싸워요.`,
  },
  {
    id: 'pets', title: '집사와 반려동물', guard: '집사',
    pool: ['고양이', '강아지', '햄스터', '앵무새', '금붕어', '거북이', '고슴도치', '토끼'],
    intro: '집사가 반려동물들을 데리고 작은 배로 강을 건너려 해요.',
    line: (a: string, b: string) => `집사가 없으면 ${josa(a, '이', '가')} ${josa(b, '을', '를')} 괴롭혀요.`,
  },
  {
    id: 'potion', title: '마법사와 물약', guard: '마법사',
    pool: ['불꽃 물약', '얼음 물약', '번개 물약', '독 물약', '바람 물약', '잠 물약', '빛 물약'],
    intro: '마법사가 물약 병들을 배로 실어 날라야 해요.',
    line: (a: string, b: string) => `마법사가 지켜보지 않으면 ${josa(a, '과', '와')} ${josa(b, '이', '가')} 섞여 터져요.`,
  },
] as const;

function farm(rng: Rng, withWeight: boolean): Draft | null {
  const f = FARMS[rng.int(FARMS.length)];
  const k = 3 + rng.int(3);
  const items = pickN(rng, f.pool, k);
  const entities: RiverEntity[] = [{ name: f.guard, rower: true }, ...items.map((name) => ({ name, rower: false }))];
  const conflicts: Conflict[] = [];
  const lines: string[] = [];
  const pr = 0.3 + rng.next() * 0.35;
  for (let a = 1; a <= k; a++) for (let b = a + 1; b <= k; b++) {
    if (rng.next() < pr) {
      const [x, y] = rng.next() < 0.5 ? [a, b] : [b, a];
      conflicts.push({ a: x, b: y, guards: [0] });
      lines.push(f.line(entities[x].name, entities[y].name));
    }
  }
  if (conflicts.length < 2) return null;
  const capacity = 2 + (rng.next() < 0.35 ? 1 : 0);
  const d: Draft = {
    theme: f.id, kind: 'boat', title: f.title, intro: f.intro, entities, capacity, conflicts,
    ruleLines: [`노는 ${f.guard}만 저을 수 있어요.`, ...lines],
  };
  if (withWeight) {
    entities[0].weight = step(rng, 60, 80, 5);
    for (let i = 1; i < entities.length; i++) entities[i].weight = step(rng, 10, 50, 5);
    const heaviest = Math.max(...entities.slice(1).map((e) => e.weight!));
    d.maxWeight = entities[0].weight + heaviest + step(rng, 0, 40, 5);
    d.capacity = 3;
    d.theme += '+w';
  }
  return d;
}

// ── 가수와 매니저 (질투하는 부부형) ─────────────
const SINGERS = ['아린', '보라', '채운', '다온', '하랑'];
function couples(rng: Rng, withWeight: boolean): Draft | null {
  const k = 2 + rng.int(3);
  const names = pickN(rng, SINGERS, k);
  const entities: RiverEntity[] = [];
  names.forEach((n) => entities.push({ name: n, rower: true }, { name: `${n} 매니저`, rower: true }));
  const conflicts: Conflict[] = [];
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (i !== j) conflicts.push({ a: 2 * i, b: 2 * j + 1, guards: [2 * i + 1] });
  const rowMode = rng.int(3); // 0 모두, 1 매니저만, 2 가수만
  if (rowMode === 1) entities.forEach((e, i) => (e.rower = i % 2 === 1));
  if (rowMode === 2) entities.forEach((e, i) => (e.rower = i % 2 === 0));
  const capacity = 2 + (rng.next() < 0.4 ? 1 : 0);
  const lines = [
    '가수는 자기 매니저가 없는 곳(배 위 포함)에서 다른 매니저와 함께 있으면 안 돼요. 다른 회사로 스카우트될지도 몰라요!',
    rowMode === 0 ? '누구나 노를 저을 수 있어요.' : rowMode === 1 ? '노는 매니저들만 저을 수 있어요.' : '노는 가수들만 저을 수 있어요.',
  ];
  const d: Draft = {
    theme: 'couples', kind: 'boat', title: '가수와 매니저', intro: `가수 ${countWord(k)}과 각자의 매니저가 공연장으로 가려고 강을 건너요.`,
    entities, capacity, conflicts, ruleLines: lines,
  };
  if (withWeight) {
    entities.forEach((e) => (e.weight = step(rng, 45, 85, 5)));
    const sorted = entities.map((e) => e.weight!).sort((a, b) => b - a);
    d.maxWeight = sorted[0] + sorted[1] - step(rng, 0, 30, 5);
    d.theme += '+w';
  }
  return d;
}

// ── 수적 열세 (선교사형) ─────────────
const OUTS = [
  { id: 'police', title: '경찰과 도둑', weak: '경찰', strong: '도둑', intro: '경찰들이 붙잡은 도둑들을 데리고 강 건너 경찰서로 가요.', why: '도둑들이 경찰을 따돌리고 달아나요' },
  { id: 'knight', title: '기사와 고블린', weak: '기사', strong: '고블린', intro: '기사들이 항복한 고블린들을 데리고 강을 건너야 해요.', why: '고블린들이 기사를 덮쳐요' },
] as const;
function outnumber(rng: Rng, withWeight: boolean): Draft | null {
  const o = OUTS[rng.int(OUTS.length)];
  const w = 2 + rng.int(4);
  const s = Math.max(2, w - rng.int(2));
  const entities: RiverEntity[] = [];
  for (let i = 0; i < w; i++) entities.push({ name: `${o.weak} ${i + 1}`, rower: true });
  for (let i = 0; i < s; i++) entities.push({ name: `${o.strong} ${i + 1}`, rower: true });
  const rowMode = rng.int(3); // 0 모두, 1 일부만
  let rowLine = '누구나 노를 저을 수 있어요.';
  if (rowMode > 0) {
    const n = entities.length;
    const chosen = new Set(pickN(rng, Array.from({ length: n }, (_, i) => i), 1 + rng.int(3)));
    entities.forEach((e, i) => (e.rower = chosen.has(i)));
    rowLine = `노는 ${listKo(entities.filter((e) => e.rower).map((e) => e.name))}만 저을 수 있어요.`;
  }
  const capacity = 2 + (rng.next() < 0.45 ? 1 : 0);
  const d: Draft = {
    theme: o.id, kind: 'boat', title: o.title, intro: o.intro, entities, capacity,
    outnumber: { weak: entities.map((_, i) => i).filter((i) => i < w), strong: entities.map((_, i) => i).filter((i) => i >= w), weakName: o.weak, strongName: o.strong },
    ruleLines: [`어느 강가에서든 배 위에서든, ${josa(o.weak, '이', '가')} 있는 곳에서 ${o.strong} 수가 ${o.weak} 수보다 많으면 ${o.why}. (${josa(o.weak, '이', '가')} 아무도 없는 곳은 괜찮아요.)`, rowLine],
  };
  if (withWeight) {
    entities.forEach((e, i) => (e.weight = i < w ? step(rng, 70, 95, 5) : step(rng, 25, 50, 5)));
    const maxSingle = Math.max(...entities.map((e) => e.weight!));
    d.maxWeight = maxSingle + step(rng, 25, 70, 5);
    d.theme += '+w';
  }
  return d;
}

// ── 무게 제한 ─────────────
function weights(rng: Rng): Draft | null {
  const t = rng.int(3);
  const entities: RiverEntity[] = [];
  let title = '', intro = '';
  if (t === 0) {
    title = '가족 뗏목'; intro = '캠핑을 마친 가족이 작은 뗏목으로 강을 건너요.';
    entities.push({ name: '아빠', rower: true, weight: step(rng, 70, 90, 5) }, { name: '엄마', rower: true, weight: step(rng, 50, 70, 5) });
    const kids = pickN(rng, ['첫째', '둘째', '막내'], 1 + rng.int(3)).sort((a, b) => ['첫째', '둘째', '막내'].indexOf(a) - ['첫째', '둘째', '막내'].indexOf(b));
    kids.forEach((k) => entities.push({ name: k, rower: true, weight: step(rng, 20, 45, 5) }));
    if (rng.next() < 0.6) entities.push({ name: '강아지', rower: false, weight: step(rng, 10, 20, 5) });
  } else if (t === 1) {
    title = '택배 기사와 상자'; intro = '택배 기사가 상자들을 작은 보트로 강 건너 마을에 날라요.';
    entities.push({ name: '기사', rower: true, weight: step(rng, 65, 80, 5) });
    const n = 3 + rng.int(3);
    for (let i = 0; i < n; i++) entities.push({ name: `상자 ${String.fromCharCode(65 + i)}`, rower: false, weight: step(rng, 10, 60, 5) });
  } else {
    title = '등산 동아리 구명보트'; intro = '등산 동아리가 구명보트 하나로 계곡을 건너요.';
    const names = pickN(rng, ['민준', '서윤', '도현', '지아', '현우', '하은', '준서'], 4 + rng.int(2));
    names.forEach((n) => entities.push({ name: n, rower: true, weight: step(rng, 40, 90, 5) }));
    if (rng.next() < 0.5) entities[rng.int(entities.length)].rower = false;
  }
  const ws = entities.map((e) => e.weight!).sort((a, b) => b - a);
  const maxWeight = Math.max(ws[0], ws[ws.length - 1] + ws[ws.length - 2]) + step(rng, 0, 30, 5);
  const capacity = 2 + (rng.next() < 0.4 ? 1 : 0);
  const nonRowers = entities.filter((e) => !e.rower).map((e) => e.name);
  const lines = [`${title.includes('뗏목') ? '뗏목은' : '보트는'} ${maxWeight}kg까지만 견뎌요.`];
  if (nonRowers.length) lines.push(`${josa(listKo(nonRowers), '은', '는')} 노를 저을 수 없어요.`);
  if (t === 1) lines[1] = '노는 기사만 저을 수 있어요.';
  return { theme: `weight${t}`, kind: 'boat', title, vessel: t === 0 ? '뗏목' : '보트', intro, entities, capacity, maxWeight, ruleLines: lines };
}

// ── 손전등 다리 (시간형) ─────────────
const WALKERS = ['지우', '민호', '서연', '하준', '할머니', '도윤', '수아', '삼촌', '이모'];
const TIMES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25];
function bridge(rng: Rng, extra: 'none' | 'kids' | 'weight'): Draft | null {
  const cave = rng.next() < 0.4;
  const n = extra === 'kids' ? 3 + rng.int(3) : 4 + rng.int(3);
  const times = pickN(rng, TIMES, n).sort((a, b) => a - b);
  const names = pickN(rng, WALKERS, n);
  const entities: RiverEntity[] = names.map((name, i) => ({ name, rower: true, time: times[i] }));
  const capacity = n >= 6 && rng.next() < 0.4 ? 3 : 2;
  const title = cave ? '랜턴 하나로 동굴 빠져나가기' : '손전등 하나로 밤길 다리 건너기';
  const intro = cave
    ? '깜깜한 동굴 출구 앞에 흔들다리가 있어요. 랜턴은 하나뿐이고, 랜턴 없이는 다리를 건널 수 없어요.'
    : '한밤중에 낡은 다리를 건너야 해요. 손전등은 하나뿐이고, 손전등 없이는 건널 수 없어요.';
  const lines = [
    `다리에는 한 번에 ${countWord(capacity)}까지만 올라갈 수 있고, 함께 건너면 가장 느린 사람 걸음에 맞춰요.`,
    `걸리는 시간: ${entities.map((e) => `${e.name} ${e.time}분`).join(', ')}.`,
  ];
  const d: Draft = { theme: cave ? 'cave' : 'bridge', kind: 'bridge', title, intro, entities, capacity, ruleLines: lines };
  if (extra === 'kids') {
    // 아이 둘: 어른 없이 둘만 남거나 둘만 건널 수 없다
    const kidNames = pickN(rng, ['꼬마 솔이', '꼬마 별이', '꼬마 콩이'], 2);
    const kidTimes = pickN(rng, [3, 4, 5, 6, 8, 10], 2);
    const base = entities.length;
    kidNames.forEach((name, i) => entities.push({ name, rower: true, time: kidTimes[i] }));
    d.conflicts = [{ a: base, b: base + 1, guards: Array.from({ length: base }, (_, i) => i) }];
    d.ruleLines[1] = `걸리는 시간: ${entities.map((e) => `${e.name} ${e.time}분`).join(', ')}.`;
    d.ruleLines.push('꼬마 둘은 어른 없이 둘만 남거나, 둘이서만 다리를 건널 수 없어요.');
    d.theme += '+kids';
    if (entities.length > 7) return null;
  } else if (extra === 'weight') {
    entities.forEach((e) => (e.weight = step(rng, 40, 90, 5)));
    const ws = entities.map((e) => e.weight!).sort((a, b) => b - a);
    d.maxWeight = ws[0] + ws[1] - step(rng, 5, 40, 5);
    d.ruleLines[1] = `걸리는 시간과 몸무게: ${entities.map((e) => `${e.name} ${e.time}분·${e.weight}kg`).join(', ')}.`;
    d.ruleLines.push(`다리는 ${d.maxWeight}kg까지만 견뎌요.`);
    d.theme += '+w';
  }
  return d;
}

type Builder = (rng: Rng) => Draft | null;
const BUILDERS: Record<Round, { id: string; fn: Builder }[]> = {
  1: [
    { id: 'farm', fn: (r) => farm(r, false) },
    { id: 'couples', fn: (r) => couples(r, false) },
    { id: 'out', fn: (r) => outnumber(r, false) },
    { id: 'weight', fn: weights },
  ],
  2: [
    { id: 'farm', fn: (r) => farm(r, false) },
    { id: 'couples', fn: (r) => couples(r, false) },
    { id: 'out', fn: (r) => outnumber(r, false) },
    { id: 'weight', fn: weights },
  ],
  3: [{ id: 'bridge', fn: (r) => bridge(r, 'none') }],
  4: [
    { id: 'farm+w', fn: (r) => farm(r, true) },
    { id: 'couples+w', fn: (r) => couples(r, true) },
    { id: 'out+w', fn: (r) => outnumber(r, true) },
    { id: 'bridge+kids', fn: (r) => bridge(r, 'kids') },
    { id: 'bridge+w', fn: (r) => bridge(r, 'weight') },
  ],
};

function explain(p: RiverPuzzle, plan: number[][]): string {
  if (p.kind === 'bridge') {
    const order = p.entities.map((e, i) => ({ t: e.time ?? 1, i })).sort((a, b) => a.t - b.t);
    const lines: string[] = [];
    // 가장 빠른 사람이 매번 데려다주는 방법(정원 2, 다른 제약 없음일 때)과 비교
    if (p.capacity === 2 && !p.conflicts && p.maxWeight === undefined) {
      const naive = order.slice(1).reduce((a, x) => a + x.t, 0) + order[0].t * (order.length - 2);
      const slow = order.slice(-2).map((x) => p.entities[x.i].name);
      const together = plan.some((g) => g.length === 2 && g.includes(order[order.length - 1].i) && g.includes(order[order.length - 2].i));
      if (naive > p.limit && together) {
        lines.push(`가장 빠른 사람이 한 명씩 데려다주면 ${naive}분이 걸리지만, 가장 느린 ${josa(slow[0], '과', '와')} ${josa(slow[1], '을', '를')} 함께 보내고 손전등은 빠른 사람이 되가져오면 ${p.limit}분으로 줄어요.`);
      } else if (naive > p.limit) {
        lines.push(`가장 빠른 사람이 한 명씩 데려다주면 ${naive}분이 걸리지만, 느린 사람끼리 짝지어 보내고 손전등은 빠른 사람이 되가져오면 ${p.limit}분으로 줄어요.`);
      } else {
        lines.push(`이번에는 가장 빠른 사람이 매번 손전등을 들고 데려다주는 방법이 가장 빨라요(${p.limit}분).`);
      }
    } else {
      const extra = p.conflicts ? '꼬마 둘을 누구와 짝지을지' : p.maxWeight !== undefined ? '무게 때문에 누구와 누가 함께 갈 수 있는지' : '';
      lines.push(extra
        ? `최소 ${p.limit}분이 걸려요. 느린 사람끼리 묶어 보내는 기본 요령에 더해, ${extra} 따져 봐야 해요.`
        : `최소 ${p.limit}분이 걸려요. 느린 사람들을 한꺼번에 묶어 보내고 손전등은 빠른 사람이 되가져오는 것이 핵심이에요.`);
    }
    return `${lines.join(' ')} 전체 순서는 판 아래에 있어요.`;
  }
  let key = '';
  for (let k = 1; k < plan.length; k += 2) {
    const g = plan[k];
    if (g.length >= 2 || g.some((i) => !p.entities[i].rower)) {
      const cargo = g.some((i) => !p.entities[i].rower) ? g.filter((i) => !p.entities[i].rower) : g;
      key = `핵심은 ${k + 1}번째 이동에서 ${josa(groupText(p, cargo), '을', '를')} 다시 이쪽으로 데려오는 것이에요. 한 번 옮긴 것을 되돌려야 조건을 지킬 수 있어요.`;
      break;
    }
  }
  if (!key) key = `돌아올 때마다 누가 ${josa(p.vessel ?? '배', '을', '를')} 몰고 오느냐가 핵심이에요.`;
  return `최소 ${p.limit}번 건너야 해요. ${key} 전체 순서는 판 아래에 있어요.`;
}

const themeOf = (r: PuzzleRecord) => (r.meta?.note ?? '').split(' ')[0];

export const make: Maker = (round, rng, existing) => {
  const list = BUILDERS[round];
  // 주제를 고르게: 가장 적게 쓰인 주제 중에서 고른다
  const counts = list.map((b) => existing.filter((r) => themeOf(r) === b.id).length);
  const min = Math.min(...counts);
  const pool = list.filter((_, i) => counts[i] === min);
  const b = rng.pick(pool);
  const d = b.fn(rng);
  if (!d) return null;
  const base: RiverPuzzle = {
    kind: d.kind, title: d.title, ...(d.vessel ? { vessel: d.vessel } : {}), story: '', entities: d.entities, capacity: d.capacity, limit: 1,
    ...(d.maxWeight !== undefined ? { maxWeight: d.maxWeight } : {}),
    ...(d.conflicts ? { conflicts: d.conflicts } : {}),
    ...(d.outnumber ? { outnumber: d.outnumber } : {}),
  };
  const o = optimum(base);
  if (!o) return null;
  const goal = d.kind === 'bridge'
    ? `모두 **${o.cost}분 안에** 건너게 하세요.`
    : `**${o.cost}번** 만에 모두 건너편으로 옮기세요.`;
  const capLine = d.kind === 'boat' ? `${d.vessel ?? '배'}에는 한 번에 ${countWord(d.capacity)}까지 탈 수 있어요.` : '';
  const wLine = d.kind === 'boat' && d.maxWeight !== undefined
    ? `무게: ${d.entities.map((e) => `${e.name} ${e.weight}kg`).join(', ')}.`
    : '';
  const puzzle: RiverPuzzle = {
    ...base, ...(d.vessel ? { vessel: d.vessel } : {}), limit: o.cost,
    story: [d.intro, capLine, ...d.ruleLines, wLine, goal].filter(Boolean).join('\n'),
  };
  const grade = gradeRiver(puzzle);
  if (!grade || grade.tier !== round) return null;
  // 계획의 비용 확인 (안전망)
  const total = o.plan.reduce((a, g) => a + crossCost(puzzle, g), 0);
  if (total !== o.cost) return null;
  return {
    puzzle,
    solution: o.plan,
    grade,
    explanation: explain(puzzle, o.plan),
    meta: { source: 'generated', note: `${b.id} ${d.theme} n=${d.entities.length} cap=${d.capacity} opt=${o.cost}` },
  };
};
