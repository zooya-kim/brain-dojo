import { useState } from 'react';
import { roundInfo } from '../../core/config';
import { josaD } from '../../core/korean';
import { ROUNDS, type Round } from '../../core/types';
import { formatMinutes, go } from '../router';
import { prepareRound } from '../roundActions';
import { useSave } from '../SaveContext';

export function Home() {
  const { data, update } = useSave();
  const [confirm, setConfirm] = useState<Round | null>(null);
  const [busy, setBusy] = useState(false);
  const ip = data.inProgress;

  const start = async (r: Round) => {
    setBusy(true);
    try {
      const next = await prepareRound(data, r);
      update(() => next);
      go(`/round/${r}`);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const onRound = (r: Round) => {
    if (ip && ip.round === r) return go(`/round/${r}`);
    if (ip) return setConfirm(r);
    void start(r);
  };

  return (
    <div className="home">
      <header className="hero">
        <p className="eyebrow">혼자 하는 두뇌 트레이닝</p>
        <h1>두뇌 연습실</h1>
        <p className="muted">라운드마다 60~90분. 앞 라운드를 70% 이상으로 통과하면 다음 라운드가 열려요.</p>
      </header>

      <section className="round-grid" aria-label="라운드">
        {ROUNDS.map((r) => {
          const info = roundInfo(r);
          const locked = r > data.unlocked;
          const best = data.best[r];
          const here = ip?.round === r ? ip : null;
          const solvedN = here?.puzzles.filter((p) => p.status !== 'active').length ?? 0;
          const time = here?.puzzles.reduce((s, p) => s + p.elapsedMs, 0) ?? 0;
          return (
            <div key={r} className={`round-card${locked ? ' locked' : ''}${here ? ' live' : ''}`}>
              <div className="round-head">
                <span className="round-no num">{String(r).padStart(2, '0')}</span>
                <div>
                  <h2>{info.name} <span className="level">{info.label}</span></h2>
                  <p className="muted">{info.subtitle}</p>
                </div>
                {locked && <span className="lock">잠김</span>}
              </div>
              <div className="round-meta">
                {best ? (
                  <span>최고 기록 <b className={`grade g-${best.grade}`}>{best.grade}</b> <span className="num">{best.percent}%</span></span>
                ) : (
                  <span className="muted">{locked ? `라운드 ${r - 1} 통과 시 열림` : '아직 기록 없음'}</span>
                )}
              </div>
              {here ? (
                <div className="round-actions">
                  <button className="btn primary" onClick={() => go(`/round/${r}`)}>
                    이어하기 · <span className="num">{solvedN}/{here.puzzles.length}</span>문제 · {formatMinutes(time)}
                  </button>
                  <button className="btn ghost small" onClick={() => setConfirm(r)}>처음부터 다시</button>
                </div>
              ) : (
                <button className="btn" disabled={locked || busy} onClick={() => onRound(r)}>
                  {locked ? '잠김' : best ? '다시 도전' : '시작하기'}
                </button>
              )}
            </div>
          );
        })}
      </section>

      {confirm && (
        <div className="sheet-backdrop" onClick={() => setConfirm(null)}>
          <div className="sheet small" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>진행 중인 라운드를 버릴까요?</h3>
            <p>
              {ip?.round === confirm
                ? `라운드 ${confirm}의 진행 상황이 사라지고 새 문제로 처음부터 시작해요.`
                : `라운드 ${ip?.round}의 진행 상황이 사라지고 라운드 ${josaD(confirm, '을', '를')} 새 문제로 시작해요.`}
            </p>
            <div className="row-actions">
              <button className="btn danger" disabled={busy} onClick={() => start(confirm)}>새로 시작</button>
              <button className="btn" onClick={() => setConfirm(null)}>취소</button>
            </div>
          </div>
        </div>
      )}

      <section className="menu-grid" aria-label="메뉴">
        <a className="menu-card" href="#/techniques">
          <b>스도쿠 기법 도감</b>
          <span className="muted">싱글부터 체인까지, 예시 판과 연습 문제</span>
        </a>
        <a className="menu-card" href="#/practice">
          <b>연습 모드</b>
          <span className="muted">{data.practice?.puzzle.status === 'active' ? '풀던 문제 이어하기' : '퍼즐 종류와 난이도를 골라 한 문제씩'}</span>
        </a>
        <a className="menu-card" href="#/stats">
          <b>기록</b>
          <span className="muted">종류별 평균 시간과 힌트 추이</span>
        </a>
      </section>
    </div>
  );
}
