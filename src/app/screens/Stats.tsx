/** 기록 화면: 라운드 결과 + 종류별 평균 시간·힌트·점수와 추이. 라운드와 연습 기록을 함께 집계. */
import { useState } from 'react';
import { roundInfo } from '../../core/config';
import type { Category, Round } from '../../core/types';
import { kindOf } from '../../puzzles/registry';
import { formatMinutes, formatMs } from '../router';
import { useSave } from '../SaveContext';
import { collectAttempts, overview, statsByType, type TypeStats } from '../stats';
import { CATEGORY_KO } from './Practice';

const CATS: Category[] = ['sudoku', 'nonogram', 'pencil', 'brain'];
const ROUND_LIST: Round[] = [1, 2, 3, 4];

const dateText = (t: number) => {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 최근 힌트 횟수 막대 (얇은 선 스타일). 0회는 바닥 점. */
function HintBars({ series }: { series: number[] }) {
  if (series.length < 3) return null;
  const max = Math.max(3, ...series);
  const w = 6;
  const h = 22;
  return (
    <svg className="hint-bars" width={series.length * w} height={h} viewBox={`0 0 ${series.length * w} ${h}`} aria-hidden="true">
      {series.map((v, i) => {
        const bh = v ? Math.max(3, (v / max) * (h - 2)) : 1;
        return <rect key={i} x={i * w + 1} y={h - bh} width={w - 2} height={bh} rx={1} />;
      })}
    </svg>
  );
}

function Trend({ d }: { d: number | null }) {
  if (d === null) return null;
  const v = Math.round(d);
  if (Math.abs(v) < 3) return <span className="trend flat" title="최근 5문제 점수가 그 앞 5문제와 비슷해요">→</span>;
  return v > 0
    ? <span className="trend up" title="최근 5문제 평균 점수가 그 앞 5문제보다 올랐어요">▲{v}</span>
    : <span className="trend down" title="최근 5문제 평균 점수가 그 앞 5문제보다 내려갔어요">▼{-v}</span>;
}

function TypeRow({ s }: { s: TypeStats }) {
  const name = kindOf(s.type)?.nameKo ?? s.type;
  return (
    <div className="stat-row">
      <div className="stat-top">
        <b>{name}</b>
        <span className="stat-bars" title="최근 문제별 힌트 횟수 (왼쪽이 오래된 것)">
          <HintBars series={s.hintSeries} />
        </span>
      </div>
      <div className="stat-line num">
        <span>{s.count}문제</span>
        <span>정답 {s.solved}</span>
        <span>평균 {s.avgSolvedMs === null ? '—' : formatMs(s.avgSolvedMs)}</span>
        <span>힌트 {Number.isInteger(s.avgHints) ? s.avgHints : s.avgHints.toFixed(1)}회</span>
        <span>
          <b>{Math.round(s.avgScore)}점</b> <Trend d={s.scoreTrend} />
        </span>
      </div>
    </div>
  );
}

export function Stats() {
  const { data } = useSave();
  const [round, setRound] = useState<Round | 0>(0);
  const attempts = collectAttempts(data);
  const ov = overview(data, attempts);
  const byType = statsByType(attempts, round || undefined);
  const recent = data.history.map((r, i) => ({ r, i })).reverse().slice(0, 20);

  if (!attempts.length && !data.history.length) {
    return (
      <div className="page">
        <a href="#/" className="back-link">← 시작 화면</a>
        <h1>기록</h1>
        <div className="center-box">
          <p>아직 기록이 없어요. 라운드나 연습 문제를 하나 풀면 여기에 쌓여요.</p>
          <a className="btn primary" href="#/practice">연습 모드로</a>
        </div>
      </div>
    );
  }

  return (
    <div className="page stats">
      <a href="#/" className="back-link">← 시작 화면</a>
      <h1>기록</h1>

      <dl className="stat-summary num">
        <div><dt>라운드</dt><dd>{ov.rounds}회 <span className="muted">· 통과 {ov.passed}</span></dd></div>
        <div><dt>연습</dt><dd>{ov.practice}문제</dd></div>
        <div><dt>정답률</dt><dd>{ov.attempts ? Math.round((ov.solved / ov.attempts) * 100) : 0}%</dd></div>
        <div><dt>푼 시간</dt><dd>{formatMinutes(ov.totalMs)}</dd></div>
      </dl>

      <section aria-label="라운드별 최고 기록" className="stat-best">
        {ROUND_LIST.map((r) => {
          const b = data.best[r];
          return (
            <div key={r} className="best-cell">
              <span className="muted small">{roundInfo(r).name}</span>
              {b ? (
                <span><b className={`grade g-${b.grade}`}>{b.grade}</b> <span className="num">{b.percent}%</span></span>
              ) : (
                <span className="muted">{r > data.unlocked ? '잠김' : '—'}</span>
              )}
            </div>
          );
        })}
      </section>

      <div className="stat-head">
        <h2>종류별</h2>
        <div className="seg" role="group" aria-label="난이도 거르기">
          <button className={round === 0 ? 'on' : ''} onClick={() => setRound(0)}>전체</button>
          {ROUND_LIST.map((r) => (
            <button key={r} className={round === r ? 'on' : ''} onClick={() => setRound(r)}>{roundInfo(r).label}</button>
          ))}
        </div>
      </div>
      <p className="muted small">평균 시간은 정답을 낸 문제만, 점수는 라운드와 같은 방식이에요. ▲▼는 최근 5문제와 그 앞 5문제의 평균 점수 차이, 막대는 최근 문제별 힌트 횟수예요.</p>
      {!byType.length && <p className="muted">이 난이도의 기록이 아직 없어요.</p>}
      {CATS.map((cat) => {
        const rows = byType.filter((s) => s.category === cat);
        if (!rows.length) return null;
        return (
          <section key={cat} className="stat-group" aria-label={CATEGORY_KO[cat]}>
            <h3>{CATEGORY_KO[cat]}</h3>
            {rows.map((s) => <TypeRow key={s.type} s={s} />)}
          </section>
        );
      })}

      {recent.length > 0 && (
        <section aria-label="최근 라운드" className="stat-rounds">
          <h2>최근 라운드</h2>
          {recent.map(({ r, i }) => (
            <a key={i} className="tech-item round-line" href={`#/result/${i}`}>
              <span><b>{roundInfo(r.round).name}</b> <span className="muted">{roundInfo(r.round).label}</span></span>
              <span className="num">
                <span className="muted">{dateText(r.finishedAt)}</span> <b className={`grade g-${r.grade}`}>{r.grade}</b> {r.percent}%
              </span>
            </a>
          ))}
        </section>
      )}
    </div>
  );
}
