import { config, roundInfo } from '../../core/config';
import { josaD } from '../../core/korean';
import { letterGrade } from '../../core/scoring';
import { kindOf } from '../../puzzles/registry';
import { formatMs } from '../router';
import { useSave } from '../SaveContext';

export function Result({ index }: { index: number }) {
  const { data } = useSave();
  const res = data.history[index];
  if (!res) {
    return (
      <div className="center-box">
        <p>결과를 찾을 수 없어요.</p>
        <a className="btn primary" href="#/">시작 화면으로</a>
      </div>
    );
  }
  const info = roundInfo(res.round);
  const totalTime = res.puzzles.reduce((s, p) => s + p.elapsedMs, 0);
  const uses = (lv: number[]) => lv.filter((l) => l === 1).length;
  const hintCount = res.puzzles.reduce((s, p) => s + uses(p.hintLevels), 0);
  const justUnlocked = res.passed && res.round < 4 && data.unlocked === res.round + 1;
  return (
    <div className="result">
      <header className="result-head">
        <p className="eyebrow">{info.name} · {info.label}</p>
        <div className={`big-grade g-${res.grade}`}>{res.grade}</div>
        <p className="score num">{res.percent}%</p>
        <p className={res.passed ? 'pass' : 'fail'}>
          {res.passed ? '통과!' : `통과 기준 ${Math.round(config.passThreshold * 100)}%에 못 미쳤어요`}
          {justUnlocked && ` 라운드 ${josaD(res.round + 1, '이', '가')} 열렸어요.`}
        </p>
        <p className="muted num">총 {formatMs(totalTime)} · 힌트 {hintCount}회</p>
      </header>
      <div className="table-wrap">
        <table className="result-table">
          <thead>
            <tr><th>#</th><th>종류</th><th>시간</th><th>힌트</th><th>오답</th><th>결과</th><th>점수</th><th>등급</th></tr>
          </thead>
          <tbody>
            {res.puzzles.map((p, i) => (
              <tr key={p.recId}>
                <td className="num">{i + 1}</td>
                <td>{kindOf(p.type)?.nameKo ?? p.type}{p.autoCandidates ? <span className="tag" title="후보 자동 채우기 사용">자동 후보</span> : null}</td>
                <td className="num">{formatMs(p.elapsedMs)}</td>
                <td className="num">{p.hintLevels.length ? `${uses(p.hintLevels)}회 (최대 ${Math.max(...p.hintLevels)}단계)` : '—'}</td>
                <td className="num">{p.wrong || '—'}</td>
                <td>{p.solved ? '정답' : p.gaveUp ? '포기' : '미완료'}</td>
                <td className="num"><b>{p.score}</b></td>
                <td><b className={`grade g-${letterGrade(p.score, config)}`}>{letterGrade(p.score, config)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">등급: S {config.gradeCutoffs.S}% 이상 · A {config.gradeCutoffs.A}% · B {config.gradeCutoffs.B}% · C 그 아래</p>
      <div className="row-actions">
        <a className="btn primary" href="#/">시작 화면으로</a>
      </div>
    </div>
  );
}
