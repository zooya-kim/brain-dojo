/**
 * 저울·동전 생성: 라운드별 설정(동전 수·기준 동전·방향 정보·가짜 수) 목록에서 아직 풀에 없는 것을 골라
 * 게임 트리 탐색으로 최소 횟수를 구해 제한으로 삼고, 최적 저울질 순서를 정답으로 저장한다.
 */
import type { Maker, PuzzleRecord, Round } from '../../../core/types';
import { def } from './kind';
import { classCount, initKnow, minWeighings, optimalPlay } from './logic';
import type { BalancePuzzle } from './types';

type Cfg = Omit<BalancePuzzle, 'weighings'>;
const single = (n: number, refs: number, fake: BalancePuzzle['fake'], needDirection: boolean): Cfg => ({ n, refs, fake, fakes: 1, needDirection });

function configs(round: Round): { group: string; cfg: Cfg }[] {
  const out: { group: string; cfg: Cfg }[] = [];
  if (round === 1) {
    for (let n = 4; n <= 9; n++) for (const f of ['heavy', 'light'] as const) out.push({ group: f, cfg: single(n, 0, f, false) });
  } else if (round === 2 || round === 3) {
    const [lo, hi] = round === 2 ? [3, 6] : [7, 12];
    for (let n = lo; n <= hi; n++) for (const refs of [0, 1]) for (const nd of [true, false]) {
      out.push({ group: `${refs}${nd ? 'd' : 'c'}`, cfg: single(n, refs, 'unknown', nd) });
    }
  } else {
    for (const n of [13, 14]) for (const refs of [0, 1]) for (const nd of [true, false]) out.push({ group: 'mid', cfg: single(n, refs, 'unknown', nd) });
    for (let n = 36; n <= 41; n++) for (const refs of [0, 1]) for (const nd of [true, false]) out.push({ group: 'big', cfg: single(n, refs, 'unknown', nd) });
    for (let n = 5; n <= 8; n++) for (const refs of [0, 1]) out.push({ group: 'pair', cfg: { n, refs, fake: 'heavy', fakes: 2, needDirection: false } });
  }
  // R4: 13~14개는 3번, 36~41개는 4번에 딱 맞는 것만 (5번짜리는 너무 길다)
  const want: Record<string, number> = { mid: 3, big: 4 };
  return out.filter((c) => !want[c.group] || minWeighings({ ...c.cfg, weighings: 0 }, 5) === want[c.group]);
}

const groupOf = (r: PuzzleRecord) => (r.meta?.note ?? '').split(' ')[0];

function explain(p: BalancePuzzle, first: { left: number[]; right: number[] } | undefined): string {
  const cases = classCount(p, initKnow(p));
  const desc = p.fakes === 2
    ? `${p.n}개 중 가짜 2개를 고르는 조합`
    : p.fake !== 'unknown'
      ? `동전 ${p.n}개 중 하나`
      : p.needDirection ? `동전 ${p.n}개 × 무거움/가벼움` : `가짜 후보 ${p.n}개`;
  const k = p.weighings;
  const s1 = `처음 가능한 경우는 ${cases}가지(${desc})이고, 저울 ${k}번으로는 결과 조합이 최대 3^${k} = ${3 ** k}가지라 가릴 수 있어요.`;
  if (!first) return s1;
  const refOn = [...first.left, ...first.right].some((i) => i >= p.n);
  const s2 = `첫 저울질은 ${first.left.length}개 대 ${first.right.length}개${refOn ? '(기준 동전 포함)' : ''}로, 왼쪽 무거움·오른쪽 무거움·평형 중 무엇이 나와도 남는 경우가 ${3 ** (k - 1)}가지 이하가 되도록 나누는 것이 핵심이에요.`;
  const s3 = k >= 2 ? ` 한 번 적게(${k - 1}번)로는 어떤 방법으로도 장담할 수 없어요.` : '';
  return `${s1} ${s2}${s3}`;
}

export const make: Maker = (round, rng, existing) => {
  const used = new Set(existing.map((r) => {
    const { weighings: _w, ...rest } = r.puzzle as BalancePuzzle;
    void _w;
    return JSON.stringify(rest);
  }));
  const all = configs(round).filter((c) => !used.has(JSON.stringify(c.cfg)));
  if (!all.length) return null;
  // 묶음(종류)을 고르게
  const groups = [...new Set(configs(round).map((c) => c.group))];
  const counts = groups.map((g) => existing.filter((r) => groupOf(r) === g).length);
  const avail = groups.filter((g) => all.some((c) => c.group === g));
  const min = Math.min(...avail.map((g) => counts[groups.indexOf(g)]));
  const pickGroup = rng.pick(avail.filter((g) => counts[groups.indexOf(g)] === min));
  const { cfg, group } = rng.pick(all.filter((c) => c.group === pickGroup));
  const k = minWeighings({ ...cfg, weighings: 0 }, 5);
  if (!k) return null;
  const puzzle: BalancePuzzle = { ...cfg, weighings: k };
  const grade = def.grader.grade(puzzle);
  if (!grade || grade.tier !== round) return null;
  const play = optimalPlay(puzzle);
  if (!play) return null;
  return {
    puzzle,
    solution: play,
    grade,
    explanation: explain(puzzle, play.plan[0]),
    meta: { source: 'generated', note: `${group} n=${cfg.n} refs=${cfg.refs} ${cfg.fake}${cfg.fakes === 2 ? ' x2' : ''}${cfg.needDirection ? ' dir' : ''} k=${k}` },
  };
};
