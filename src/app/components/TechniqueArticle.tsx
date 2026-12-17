/** 기법 도감 본문: 설명 + 실제 문제에서 뽑은 예시 판 */
import { useEffect, useState } from 'react';
import type { PuzzleRecord } from '../../core/types';
import { parseGrid } from '../../puzzles/sudoku/grid';
import { describeStep } from '../../puzzles/sudoku/hints';
import type { Step } from '../../puzzles/sudoku/logic/techniques';
import { techniqueInfo } from '../../puzzles/sudoku/techniqueInfo';
import { SudokuGrid } from '../../puzzles/sudoku/view/SudokuGrid';

export interface PracticeEntry {
  tech: string;
  quality: number;
  record: PuzzleRecord<{ grid: string }, string>;
  snapshot: { values: number[]; cands: number[]; step: Step };
}

let cache: Record<string, PracticeEntry> | null = null;
export async function loadPractice(): Promise<Record<string, PracticeEntry>> {
  if (!cache) cache = (await import('../../data/sudoku.practice.json')).default as unknown as Record<string, PracticeEntry>;
  return cache;
}

export function TechniqueArticle({ id, showPracticeLink = true }: { id: string; showPracticeLink?: boolean }) {
  const info = techniqueInfo(id);
  const [entry, setEntry] = useState<PracticeEntry | null>(null);
  useEffect(() => {
    loadPractice().then((p) => setEntry(p[id] ?? null));
  }, [id]);
  if (!info) return <p>알 수 없는 기법이에요.</p>;
  const desc = entry ? describeStep(entry.snapshot.step) : null;
  return (
    <article className="tech-article">
      <p className="tier-badge">단계 {info.tier} · {['', '라운드 1', '라운드 2', '라운드 3', '라운드 4'][info.tier]}</p>
      <h2>{info.name}</h2>
      <p className="lead">{info.summary}</p>
      {info.body.map((b) => <p key={b}>{b}</p>)}
      {entry && desc && (
        <figure className="tech-example">
          <SudokuGrid
            small
            values={entry.snapshot.values}
            givens={parseGrid(entry.record.puzzle.grid)}
            notes={new Array(81).fill(0)}
            showCands={entry.snapshot.cands}
            mark={desc.level3.mark}
          />
          <figcaption>
            <b>예시</b> — 실제 문제의 한 장면입니다. 노란 칸이 기법을 이루는 칸, 빨간 숫자가 지워지는 후보, 초록 숫자가 들어갈 숫자예요.
            <br />
            {desc.level3.text}
          </figcaption>
        </figure>
      )}
      {showPracticeLink && entry && (
        <a className="btn primary" href={`#/technique-practice/${id}`}>연습 문제 풀기</a>
      )}
    </article>
  );
}
