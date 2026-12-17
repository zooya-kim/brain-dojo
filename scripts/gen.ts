/**
 * 문제 풀 생성기.
 *   npm run gen                       # 모든 종류·라운드를 목표 개수까지 채움 (기존 문제 유지)
 *   npm run gen -- --type sudoku      # 한 종류만
 *   npm run gen -- --round 3          # 한 라운드만
 *   npm run gen -- --count 16         # 목표 개수 변경 (기본 12, 최소 8)
 *   npm run gen -- --fresh            # 기존 문제를 버리고 새로 생성
 *   npm run gen -- --ensure           # 부족할 때만 생성 (빌드 전 자동 실행용)
 * 생성된 모든 문제는 유일해·등급 검사를 통과한 것만 저장된다.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRng } from '../src/core/rng';
import { ROUNDS, type Maker, type PuzzleRecord, type Round } from '../src/core/types';
import { loadBrain, fullCatalog } from './lib/brain';
import { makeNonogram } from '../src/puzzles/nonogram/generator';
import { makeDiagonal, makeEvenOdd, makeKiller, makeSudoku } from '../src/puzzles/sudoku/generator';
import { parseGrid } from '../src/puzzles/sudoku/grid';
import { gradeFromTrace, logicSolve, type Snapshot, sudokuGrader } from '../src/puzzles/sudoku/logic/solver';
import type { SudokuPuzzle } from '../src/puzzles/sudoku/validator';
import { TECH_TIER, TECHNIQUES, type TechId } from '../src/puzzles/sudoku/logic/techniques';
import { DATA_DIR, poolPath, readPool, seedOf, writeJson } from './lib/pool';


// ── 스도쿠 기법 도감 연습 문제 수집 ───────────────
export interface PracticeEntry {
  tech: TechId;
  quality: number;
  record: PuzzleRecord;
  snapshot: Snapshot;
}
const PRACTICE_PATH = join(DATA_DIR, 'sudoku.practice.json');
const practice: Partial<Record<TechId, PracticeEntry>> = existsSync(PRACTICE_PATH)
  ? JSON.parse(readFileSync(PRACTICE_PATH, 'utf8'))
  : {};
let practiceDirty = false;

function collectPractice(grid: string, solution: string, trace: ReturnType<typeof logicSolve>) {
  const grade = gradeFromTrace(trace);
  if (!grade) return;
  for (const [tech, snap] of Object.entries(trace.firstUse) as [TechId, Snapshot][]) {
    // 해당 기법이 가장 어려운 기법이면 3, 같은 단계면 2, 아니면 1
    const quality = grade.hardest === tech ? 3 : TECH_TIER[tech] === grade.tier ? 2 : 1;
    const cur = practice[tech];
    if (cur && cur.quality >= quality) continue;
    practice[tech] = {
      tech, quality, snapshot: snap,
      record: {
        id: `sudoku-practice-${tech}`, type: 'sudoku', round: grade.tier, puzzle: { grid }, solution, grade,
        meta: { source: 'generated', title: tech },
      },
    };
    practiceDirty = true;
  }
}

const makers: Record<string, Maker> = {
  // 두뇌 퍼즐: src/puzzles/brain/<type>/generator.ts 의 make 를 자동 등록
  sudoku: (round, rng) => {
    const p = makeSudoku(round, rng);
    const trace = logicSolve(parseGrid(p.grid), { snapshots: true });
    collectPractice(p.grid, p.solution, trace);
    const grade = gradeFromTrace(trace);
    if (!grade || grade.tier !== round) return null;
    return { puzzle: { grid: p.grid }, solution: p.solution, grade, meta: { source: 'generated' } };
  },
  // 스도쿠 변형: R1·R2 = 대각선·짝홀, R3·R4 = 대각선·짝홀·킬러(4개 이상). 모자란 변형부터 채운다.
  sudokuv: (round, rng, existing) => {
    const kinds = round <= 2 ? (['diagonal', 'evenodd'] as const) : (['killer', 'diagonal', 'evenodd'] as const);
    const quota = round <= 2 ? 6 : 4;
    const count = (v: string) => existing.filter((r) => (r.puzzle as SudokuPuzzle).variant === v).length;
    const short = kinds.filter((v) => count(v) < quota);
    const variant = rng.pick(short.length ? short : [...kinds]);
    const p = variant === 'killer' ? makeKiller(round, rng) : variant === 'diagonal' ? makeDiagonal(round, rng) : makeEvenOdd(round, rng);
    if (!p) return null;
    const grade = sudokuGrader.grade(p.puzzle);
    if (!grade || grade.tier !== round) return null;
    return { puzzle: p.puzzle, solution: p.solution, grade, meta: { source: 'generated', note: variant } };
  },
  nonogram: (round, rng, existing) => {
    const used = new Set(existing.map((r) => (r.meta?.note ?? '').split('/')[0]));
    // 라운드 4에는 2~3색 컬러 노노그램을 4개 이상 섞는다
    const colorCount = existing.filter((r) => (r.puzzle as { palette: string[] }).palette.length > 1).length;
    const c = makeNonogram(round, rng, used, round === 4 && colorCount < 4);
    if (!c) return null;
    return { puzzle: c.puzzle, solution: c.solution, grade: c.grade, meta: { ...c.meta, title: c.puzzle.title } };
  },
};

for (const b of await loadBrain()) if (b.make) makers[b.def.type] = b.make;
const catalog = await fullCatalog();
const catalogByType = (t: string) => catalog.find((c) => c.type === t);

// ── 인자 ──────────────────────────────────────
const args = process.argv.slice(2);
const opt = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (k: string) => args.includes(`--${k}`);
const types = opt('type') ? [opt('type')!] : Object.keys(makers);
const rounds: Round[] = opt('round') ? [Number(opt('round')) as Round] : ROUNDS;
const target = Math.max(8, Number(opt('count') ?? 12));
const MAX_ATTEMPTS: Record<string, number> = { sudoku: 60000, sudokuv: 20000, nonogram: 4000 };

for (const type of types) {
  const make = makers[type];
  const cat = catalogByType(type);
  if (!make || !cat) throw new Error(`알 수 없는 종류: ${type}`);
  for (const round of rounds) {
    let pool = flag('fresh') ? [] : readPool(type, round);
    if (pool.length >= target && (flag('ensure') || !flag('fresh'))) {
      console.log(`✓ ${type} r${round}: ${pool.length}개 (충분)`);
      continue;
    }
    const seen = new Set(pool.map((r) => JSON.stringify(r.puzzle)));
    const rng = createRng(seedOf(`${type}/${round}/${pool.length}/${opt('seed') ?? ''}`));
    const t0 = Date.now();
    let attempts = 0;
    while (pool.length < target && attempts < (MAX_ATTEMPTS[type] ?? 20000)) {
      attempts++;
      const m = make(round, rng, pool);
      if (!m) continue;
      const key = JSON.stringify(m.puzzle);
      if (seen.has(key)) continue;
      // 최종 관문: 유일해 + 등급 재확인
      if (cat.validator.countSolutions(m.puzzle, 2) !== 1) continue;
      if (!cat.validator.isSolution(m.puzzle, m.solution)) continue;
      const g = cat.grader?.grade(m.puzzle);
      if (!g || g.tier !== round) continue;
      seen.add(key);
      const id = `${type}-r${round}-${String(pool.length + 1).padStart(3, '0')}`;
      pool.push({ id, type, round, ...m });
      process.stdout.write(`  ${id} (${attempts}회 시도)\n`);
    }
    pool = pool.sort((a, b) => a.grade.score - b.grade.score).map((r, i) => ({
      ...r, id: `${type}-r${round}-${String(i + 1).padStart(3, '0')}`,
    }));
    writeJson(poolPath(type, round), pool);
    const ok = pool.length >= 8 ? '✓' : '✗ 부족';
    console.log(`${ok} ${type} r${round}: ${pool.length}개, ${attempts}회 시도, ${((Date.now() - t0) / 1000).toFixed(1)}초`);
  }
}

// 기법 도감: 빠진 기법이 있으면 더 찾아본다
if (types.includes('sudoku')) {
  // 마지막 칸(풀 하우스)은 정의상 가장 어려운 기법이 될 수 없으므로 품질 2면 충분
  const need = (id: TechId) => (id === 'full-house' ? 2 : 3);
  const missing = () => TECHNIQUES.filter((t) => (practice[t.id]?.quality ?? 0) < need(t.id)).map((t) => t.id);
  const rng = createRng(seedOf('sudoku-practice'));
  let tries = 0;
  while (missing().length && tries < 30000) {
    tries++;
    makers.sudoku((2 + (tries % 3)) as Round, rng, []);
  }
  if (practiceDirty || !existsSync(PRACTICE_PATH)) writeJson(PRACTICE_PATH, practice);
  const all = TECHNIQUES.map((t) => `${t.id}:${practice[t.id]?.quality ?? '없음'}`);
  console.log(`기법 도감 연습 문제 (품질 3=그 기법이 가장 어려운 문제): ${all.join(' ')}`);
}

// 목록
const manifest: Record<string, Record<string, number>> = {};
for (const type of Object.keys(makers)) {
  manifest[type] = {};
  for (const r of ROUNDS) manifest[type][`r${r}`] = readPool(type, r).length;
}
writeJson(join(DATA_DIR, 'manifest.json'), manifest);
