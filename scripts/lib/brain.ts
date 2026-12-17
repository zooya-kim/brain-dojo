/**
 * Node(스크립트·테스트)에서 폴더 하나로 된 퍼즐 종류를 자동으로 찾는다:
 *   src/puzzles/brain/<type>/  (두뇌 예능형)
 *   src/puzzles/pencil/<type>/ (연필 퍼즐)
 * 각 폴더의 kind.ts (def) 와 generator.ts (make).
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Category, Maker } from '../../src/core/types';
import { CATALOG, type CatalogEntry } from '../../src/puzzles/catalog';
import type { BrainDef } from '../../src/puzzles/brain/common/def';

const PUZZLES_DIR = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..', 'src', 'puzzles');
const FOLDER_KINDS: { dir: string; category: Category }[] = [
  { dir: 'brain', category: 'brain' },
  { dir: 'pencil', category: 'pencil' },
];

export interface BrainEntry {
  def: BrainDef;
  make: Maker | null;
  category: Category;
}

/** 두뇌·연필 퍼즐 폴더 전체 (이름은 역사적 이유로 loadBrain) */
export async function loadBrain(only?: string): Promise<BrainEntry[]> {
  const out: BrainEntry[] = [];
  for (const { dir: top, category } of FOLDER_KINDS) {
    const base = join(PUZZLES_DIR, top);
    if (!existsSync(base)) continue;
    for (const dir of readdirSync(base, { withFileTypes: true })) {
      if (!dir.isDirectory() || dir.name === 'common') continue;
      if (only && dir.name !== only) continue;
      const kindPath = join(base, dir.name, 'kind.ts');
      if (!existsSync(kindPath)) continue;
      const { def } = (await import(pathToFileURL(kindPath).href)) as { def: BrainDef };
      if (def.type !== dir.name) throw new Error(`${kindPath}: def.type(${def.type}) 가 폴더 이름과 다름`);
      const genPath = join(base, dir.name, 'generator.ts');
      const make = existsSync(genPath) ? ((await import(pathToFileURL(genPath).href)) as { make: Maker }).make : null;
      out.push({ def, make, category });
    }
  }
  return out.sort((a, b) => a.def.type.localeCompare(b.def.type));
}

/** 스도쿠·노노그램 + 폴더형 퍼즐(두뇌·연필) 전체 */
export async function fullCatalog(): Promise<CatalogEntry[]> {
  const kinds = await loadBrain();
  return [
    ...CATALOG,
    ...kinds.map(({ def, category }) => ({ type: def.type, category, nameKo: def.nameKo, validator: def.validator, grader: def.grader })),
  ];
}
