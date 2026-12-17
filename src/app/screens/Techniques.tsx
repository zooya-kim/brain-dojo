import { useEffect, useState } from 'react';
import type { PuzzleRecord } from '../../core/types';
import { kindOf } from '../../puzzles/registry';
import { TECHNIQUE_INFO } from '../../puzzles/sudoku/techniqueInfo';
import { PuzzlePlayer } from '../components/PuzzlePlayer';
import { loadPractice, TechniqueArticle } from '../components/TechniqueArticle';
import type { PuzzleProgress } from '../store/progress';

export function TechniqueList() {
  return (
    <div className="page">
      <a href="#/" className="back-link">← 시작 화면</a>
      <h1>스도쿠 기법 도감</h1>
      <p className="muted">라운드가 오를수록 필요한 기법이 한 단계씩 늘어나요. 힌트 2단계에서 여기로 바로 올 수 있어요.</p>
      {[1, 2, 3, 4].map((tier) => (
        <section key={tier} className="tech-tier">
          <h2>단계 {tier} <span className="muted">— 라운드 {tier}</span></h2>
          <div className="tech-list">
            {TECHNIQUE_INFO.filter((t) => t.tier === tier).map((t) => (
              <a key={t.id} className="tech-item" href={`#/techniques/${t.id}`}>
                <b>{t.name}</b>
                <span className="muted">{t.summary}</span>
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function TechniqueDetail({ id }: { id: string }) {
  return (
    <div className="page">
      <a href="#/techniques" className="back-link">← 기법 도감</a>
      <TechniqueArticle id={id} />
    </div>
  );
}

/** 기법 연습 문제: 라운드 점수와 무관, 기록에 남기지 않는다 */
export function TechniquePractice({ id }: { id: string }) {
  const [rec, setRec] = useState<PuzzleRecord | null>(null);
  const [progress, setProgress] = useState<PuzzleProgress | null>(null);
  useEffect(() => {
    loadPractice().then((p) => {
      const e = p[id];
      if (!e) return;
      setRec(e.record as PuzzleRecord);
      setProgress({
        recId: e.record.id, type: 'sudoku', category: 'sudoku', status: 'active', elapsedMs: 0,
        hintLevels: [], wrong: 0, autoCandidates: false, moves: [],
      });
    });
  }, [id]);
  const info = TECHNIQUE_INFO.find((t) => t.id === id);
  if (!rec || !progress) return <div className="center-box">연습 문제를 불러오는 중…</div>;
  return (
    <div className="page">
      <a href={`#/techniques/${id}`} className="back-link">← {info?.name ?? '기법'} 설명</a>
      <h1>연습: {info?.name}</h1>
      <p className="muted">이 문제를 풀려면 ‘{info?.name}’이(가) 꼭 필요해요. 점수에는 들어가지 않아요.</p>
      <PuzzlePlayer kind={kindOf('sudoku')!} rec={rec} progress={progress} onProgress={setProgress} />
    </div>
  );
}
