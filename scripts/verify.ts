/** 저장된 모든 문제를 다시 검사: 유일해, 정답 일치, 등급 = 소속 라운드, 최소 8개. 실패하면 종료 코드 1. */
import { ROUNDS } from '../src/core/types';
import { fullCatalog } from './lib/brain';
import { readPool } from './lib/pool';

const CATALOG = await fullCatalog();
const only = process.argv.includes('--type') ? process.argv[process.argv.indexOf('--type') + 1] : null;
let failed = 0;
for (const cat of CATALOG.filter((c) => !only || c.type === only)) {
  for (const round of ROUNDS) {
    const pool = readPool(cat.type, round);
    const problems: string[] = [];
    if (pool.length < 8) problems.push(`문제 수 ${pool.length}개 (최소 8개)`);
    for (const rec of pool) {
      if (rec.round !== round) problems.push(`${rec.id}: 라운드 표기 불일치`);
      if (cat.validator.countSolutions(rec.puzzle, 2) !== 1) problems.push(`${rec.id}: 해가 유일하지 않음`);
      if (!cat.validator.isSolution(rec.puzzle, rec.solution)) problems.push(`${rec.id}: 저장된 정답이 틀림`);
      if (cat.grader) {
        const g = cat.grader.grade(rec.puzzle);
        if (!g || g.tier !== round) problems.push(`${rec.id}: 등급 ${g?.tier ?? '범위 밖'} ≠ 라운드 ${round}`);
        else if (g.hardest !== rec.grade.hardest) problems.push(`${rec.id}: 저장된 등급 정보가 다름`);
      }
    }
    if (problems.length) {
      failed += problems.length;
      console.log(`✗ ${cat.type} r${round}`);
      for (const p of problems) console.log(`   - ${p}`);
    } else {
      console.log(`✓ ${cat.type} r${round}: ${pool.length}개 모두 통과`);
    }
  }
}
if (failed) {
  console.error(`검증 실패 ${failed}건`);
  process.exit(1);
}
