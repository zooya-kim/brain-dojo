/**
 * 연습 모드
 *  #/practice                — 종류·난이도 고르기
 *  #/practice/<type>/<round> — 한 문제씩 풀기 (진행은 라운드와 따로 1개 저장, 점수는 기록 화면에만)
 */
import { useEffect, useState } from 'react';
import { roundInfo } from '../../core/config';
import { randomRng } from '../../core/rng';
import type { Category, PuzzleRecord, Round } from '../../core/types';
import { KINDS, kindOf } from '../../puzzles/registry';
import { PuzzlePlayer } from '../components/PuzzlePlayer';
import { loadPool } from '../pools';
import { startPractice, updatePractice } from '../practiceActions';
import { formatMs, go } from '../router';
import { puzzleScore } from '../roundActions';
import { useSave } from '../SaveContext';
import { usePlayTimer } from '../useTimer';

export const CATEGORY_KO: Record<Category, string> = {
  sudoku: '스도쿠',
  nonogram: '노노그램',
  pencil: '연필 퍼즐',
  brain: '두뇌 퍼즐',
};
const CATS: Category[] = ['sudoku', 'nonogram', 'pencil', 'brain'];
const ROUND_LIST: Round[] = [1, 2, 3, 4];

export function PracticeHome() {
  const { data } = useSave();
  const pr = data.practice;
  const prKind = pr ? kindOf(pr.puzzle.type) : undefined;
  const counts = new Map<string, number>();
  for (const e of data.practiceLog) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  return (
    <div className="page">
      <a href="#/" className="back-link">← 시작 화면</a>
      <h1>연습 모드</h1>
      <p className="muted">종류와 난이도를 골라 한 문제씩 풀어요. 라운드 점수나 잠금에는 영향이 없고, 기록 화면에만 남아요.</p>

      {pr && prKind && pr.puzzle.status === 'active' && (
        <a className="practice-resume" href={`#/practice/${pr.puzzle.type}/${pr.round}`}>
          <span>
            <b>이어하기</b> · {prKind.nameKo} <span className="muted">{roundInfo(pr.round).label}</span>
          </span>
          <span className="num muted">{formatMs(pr.puzzle.elapsedMs)} →</span>
        </a>
      )}

      {CATS.map((cat) => {
        const kinds = KINDS.filter((k) => k.category === cat);
        if (!kinds.length) return null;
        return (
          <section key={cat} className="practice-group" aria-label={CATEGORY_KO[cat]}>
            <h2>{CATEGORY_KO[cat]}</h2>
            {kinds.map((k) => (
              <div key={k.type} className="practice-row">
                <div className="practice-name">
                  <b>{k.nameKo}</b>
                  {counts.get(k.type) ? <span className="muted small num">{counts.get(k.type)}문제 풀었어요</span> : null}
                </div>
                <div className="seg" role="group" aria-label={`${k.nameKo} 난이도`}>
                  {ROUND_LIST.map((r) => (
                    <a key={r} href={`#/practice/${k.type}/${r}`} aria-label={`${k.nameKo} ${roundInfo(r).label}`}>
                      {roundInfo(r).label}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

export function PracticePlay({ type, round }: { type: string; round: Round }) {
  const { data, update } = useSave();
  const kind = kindOf(type);
  const [loaded, setLoaded] = useState<{ key: string; pool: PuzzleRecord[] } | null>(null);
  const key = `${type}/${round}`;
  const pool = loaded?.key === key ? loaded.pool : null;

  useEffect(() => {
    if (!kind) return;
    let alive = true;
    loadPool(type, round).then((p) => alive && setLoaded({ key: `${type}/${round}`, pool: p }));
    return () => {
      alive = false;
    };
  }, [kind, type, round]);

  const pr = data.practice;
  const mine = pr && pr.round === round && pr.puzzle.type === type ? pr : null;
  const rec = mine && pool ? pool.find((r) => r.id === mine.puzzle.recId) ?? null : null;

  // 이 종류·난이도의 진행이 없으면(또는 문제 풀이 바뀌어 찾을 수 없으면) 새 문제
  useEffect(() => {
    if (!kind || !pool || !pool.length || rec) return;
    update((d) => startPractice(d, kind.category, round, pool, type, randomRng()));
  }, [kind, pool, rec, round, type, update]);

  usePlayTimer((dt) => {
    update((d) => {
      const c = d.practice;
      if (!c || c.round !== round || c.puzzle.type !== type || c.puzzle.status !== 'active') return d;
      return { ...d, practice: { ...c, puzzle: { ...c.puzzle, elapsedMs: c.puzzle.elapsedMs + dt } } };
    });
  }, [type, round, update]);

  if (!kind) {
    return (
      <div className="center-box">
        <p>없는 퍼즐 종류예요.</p>
        <a className="btn primary" href="#/practice">연습 모드로</a>
      </div>
    );
  }
  const next = () => {
    if (!pool) return;
    update((d) => startPractice(d, kind.category, round, pool, type, randomRng(), mine?.puzzle.recId));
    window.scrollTo(0, 0);
  };
  const p = mine?.puzzle;
  const finished = p && p.status !== 'active';
  const score = p && finished ? puzzleScore(p, round) : null;

  return (
    <div className="page">
      <a href="#/practice" className="back-link">← 연습 모드</a>
      <div className="play-head">
        <h1>{kind.nameKo}</h1>
        <div className="seg" role="group" aria-label="난이도">
          {ROUND_LIST.map((r) => (
            <button key={r} className={r === round ? 'on' : ''} onClick={() => go(`/practice/${type}/${r}`)}>
              {roundInfo(r).label}
            </button>
          ))}
        </div>
      </div>
      {!pool ? (
        <div className="loading">불러오는 중…</div>
      ) : !pool.length ? (
        <div className="center-box">이 난이도에는 문제가 없어요.</div>
      ) : !rec || !p ? (
        <div className="loading">문제를 고르는 중…</div>
      ) : (
        <>
          <p className="muted small num practice-meta">
            <span>{roundInfo(round).name} 수준 · 연습</span>
            <span>{formatMs(p.elapsedMs)}</span>
          </p>
          <PuzzlePlayer
            key={rec.id}
            kind={kind}
            rec={rec}
            progress={p}
            onProgress={(np) => update((d) => updatePractice(d, np))}
            scoreText={score && p.status === 'solved'
              ? `연습 점수 ${score.score}점 (시간 −${score.timePenalty}, 힌트 −${score.hintPenalty}, 오답 −${score.wrongPenalty})`
              : undefined}
            footer={
              finished ? (
                <div className="actions">
                  <button className="btn primary" onClick={next}>다음 문제 →</button>
                  <a className="btn" href="#/practice">다른 종류</a>
                </div>
              ) : undefined
            }
          />
          {!finished && (
            <div className="row-actions">
              <button className="btn ghost small" onClick={next} title="기록하지 않고 다른 문제로 바꿔요">다른 문제로 바꾸기</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
