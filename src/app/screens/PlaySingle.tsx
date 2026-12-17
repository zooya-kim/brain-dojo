/**
 * 문제 하나만 풀기: #/play/<type>/<round>/<n>
 * 라운드 점수·기록에 들어가지 않는다 (점검용, 이후 연습 모드의 바탕).
 */
import { useEffect, useState } from 'react';
import type { PuzzleRecord, Round } from '../../core/types';
import { KINDS, kindOf } from '../../puzzles/registry';
import { PuzzlePlayer } from '../components/PuzzlePlayer';
import { loadPool } from '../pools';
import { go } from '../router';
import type { PuzzleProgress } from '../store/progress';

const fresh = (rec: PuzzleRecord, category: PuzzleProgress['category']): PuzzleProgress => ({
  recId: rec.id, type: rec.type, category, status: 'active', elapsedMs: 0,
  hintLevels: [], wrong: 0, autoCandidates: false, moves: [],
});

export function PlaySingle({ type, round, n }: { type?: string; round: Round; n: number }) {
  const kind = type ? kindOf(type) : undefined;
  // 풀은 (종류, 라운드) 키와 함께 보관: 종류를 바꾼 직후 이전 종류의 풀로 그리지 않도록
  const [loaded, setLoaded] = useState<{ key: string; pool: PuzzleRecord[] } | null>(null);
  const [progress, setProgress] = useState<PuzzleProgress | null>(null);
  const poolKey = `${kind?.type}/${round}`;

  useEffect(() => {
    if (!kind) return;
    let alive = true;
    loadPool(kind.type, round).then((pool) => alive && setLoaded({ key: `${kind.type}/${round}`, pool }));
    return () => { alive = false; };
  }, [kind, round]);

  const pool = loaded?.key === poolKey ? loaded.pool : null;
  const rec = pool?.[n - 1];
  useEffect(() => {
    if (rec && kind) setProgress(fresh(rec, kind.category));
  }, [rec, kind]);

  if (!kind) {
    return (
      <div className="page">
        <a href="#/" className="back-link">← 시작 화면</a>
        <h1>문제 하나씩 풀기</h1>
        <div className="tech-list">
          {KINDS.map((k) => (
            <a key={k.type} className="tech-item" href={`#/play/${k.type}/1/1`}>
              <b>{k.nameKo}</b>
              <span className="muted">{k.type}</span>
            </a>
          ))}
        </div>
      </div>
    );
  }
  const nav = (t: string, r: number, i: number) => go(`/play/${t}/${r}/${i}`);
  return (
    <div className="page">
      <a href="#/play" className="back-link">← 종류 목록</a>
      <div className="play-head">
        <h1>{kind.nameKo}</h1>
        <div className="seg" role="group" aria-label="라운드">
          {[1, 2, 3, 4].map((r) => (
            <button key={r} className={r === round ? 'on' : ''} onClick={() => nav(kind.type, r, 1)}>R{r}</button>
          ))}
        </div>
      </div>
      {!pool ? (
        <div className="loading">불러오는 중…</div>
      ) : !rec || !progress || progress.recId !== rec.id ? (
        <div className="center-box">이 라운드에 {n}번 문제가 없어요. (문제 {pool.length}개)</div>
      ) : (
        <>
          <p className="muted small num">
            {rec.id} · 등급 {rec.grade.tier} · {rec.grade.hardest} · 세부 {rec.grade.score}
            {rec.meta?.note ? ` · ${rec.meta.note}` : ''}
          </p>
          <PuzzlePlayer
            key={rec.id}
            kind={kind}
            rec={rec}
            progress={progress}
            onProgress={setProgress}
            footer={
              <div className="actions">
                <button className="btn" onClick={() => setProgress(fresh(rec, kind.category))}>다시 풀기</button>
                {n < pool.length && <button className="btn primary" onClick={() => nav(kind.type, round, n + 1)}>다음 문제 →</button>}
              </div>
            }
          />
          <div className="row-actions">
            <button className="btn ghost small" disabled={n <= 1} onClick={() => nav(kind.type, round, n - 1)}>← 이전</button>
            <span className="muted small num" style={{ alignSelf: 'center' }}>{n} / {pool.length}</span>
            <button className="btn ghost small" disabled={n >= pool.length} onClick={() => nav(kind.type, round, n + 1)}>다음 →</button>
          </div>
        </>
      )}
    </div>
  );
}
