/**
 * 라운드 진행 화면. 진행 상황은 저장 데이터의 inProgress 에 있으므로
 * 새로고침·앱 전환 후에도 같은 문제·같은 판·같은 시간에서 이어진다.
 */
import { useEffect, useState } from 'react';
import { roundInfo } from '../../core/config';
import { josaD } from '../../core/korean';
import type { PuzzleRecord, Round } from '../../core/types';
import { kindOf } from '../../puzzles/registry';
import { PuzzlePlayer } from '../components/PuzzlePlayer';
import { findRecord } from '../pools';
import { formatMs, go } from '../router';
import { finishRound, puzzleScore } from '../roundActions';
import type { PuzzleProgress } from '../store/progress';
import { useSave } from '../SaveContext';
import { usePlayTimer } from '../useTimer';

export function RoundScreen({ round }: { round: Round }) {
  const { data, update, flush } = useSave();
  const ip = data.inProgress;
  const [recs, setRecs] = useState<Record<string, PuzzleRecord> | null>(null);
  const [missing, setMissing] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  // 문제 불러오기
  useEffect(() => {
    if (!ip || ip.round !== round) return;
    let alive = true;
    (async () => {
      const out: Record<string, PuzzleRecord> = {};
      for (const p of ip.puzzles) {
        const r = await findRecord(p.type, round, p.recId);
        if (!r) {
          if (alive) setMissing(true);
          return;
        }
        out[p.recId] = r;
      }
      if (alive) setRecs(out);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ip?.startedAt, round]);

  // 타이머: 화면이 보이고 현재 문제가 진행 중일 때만 흐른다
  usePlayTimer((dt) => {
    update((d) => {
      const cur = d.inProgress;
      if (!cur || cur.round !== round) return d;
      const p = cur.puzzles[cur.current];
      if (!p || p.status !== 'active') return d;
      const puzzles = cur.puzzles.slice();
      puzzles[cur.current] = { ...p, elapsedMs: p.elapsedMs + dt };
      return { ...d, inProgress: { ...cur, puzzles } };
    });
  }, [round, update]);

  if (!ip || ip.round !== round) {
    return (
      <div className="center-box">
        <p>진행 중인 라운드 {josaD(round, '이', '가')} 없어요.</p>
        <a className="btn primary" href="#/">시작 화면으로</a>
      </div>
    );
  }
  if (missing) {
    return (
      <div className="center-box">
        <p>문제 풀이 새로 만들어져서 저장된 진행 상황의 문제를 찾을 수 없어요. 이 진행은 버리고 새로 시작해 주세요.</p>
        <button className="btn primary" onClick={() => { update((d) => ({ ...d, inProgress: null })); go('/'); }}>시작 화면으로</button>
      </div>
    );
  }
  if (!recs) return <div className="center-box">문제를 불러오는 중…</div>;

  const cur = ip.puzzles[ip.current];
  const rec = recs[cur.recId];
  const kind = kindOf(cur.type)!;
  const doneN = ip.puzzles.filter((p) => p.status !== 'active').length;
  const total = ip.puzzles.reduce((s, p) => s + p.elapsedMs, 0);
  const info = roundInfo(round);

  const setProgress = (p: PuzzleProgress) =>
    update((d) => {
      const c = d.inProgress;
      if (!c) return d;
      const puzzles = c.puzzles.slice();
      puzzles[c.current] = p;
      return { ...d, inProgress: { ...c, puzzles } };
    });
  const goto = (i: number) => update((d) => (d.inProgress ? { ...d, inProgress: { ...d.inProgress, current: i } } : d));
  const nextIdx = () => {
    for (let k = 1; k <= ip.puzzles.length; k++) {
      const i = (ip.current + k) % ip.puzzles.length;
      if (ip.puzzles[i].status === 'active') return i;
    }
    return -1;
  };
  const end = () => {
    const r = finishRound(data);
    update(() => r.data);
    setTimeout(() => {
      flush();
      go(`/result/${r.index}`);
    }, 0);
  };

  const score = cur.status === 'solved' ? puzzleScore(cur, round) : null;
  const ni = nextIdx();

  return (
    <div className="round">
      <div className="round-bar">
        <a href="#/" className="back" aria-label="시작 화면">←</a>
        <div className="round-title">
          <b>{info.name}</b> <span className="muted">{info.label}</span>
        </div>
        <div className="timers num" aria-label="풀이 시간">
          <span title="이 문제">{formatMs(cur.elapsedMs)}</span>
          <span className="muted" title="라운드 전체"> / {formatMs(total)}</span>
        </div>
      </div>
      <div className="progress" aria-label={`${doneN}/${ip.puzzles.length} 완료`}>
        <div className="progress-fill" style={{ width: `${(doneN / ip.puzzles.length) * 100}%` }} />
      </div>
      <nav className="chips" aria-label="문제 목록">
        {ip.puzzles.map((p, i) => (
          <button
            key={p.recId}
            className={`chip ${p.status}${i === ip.current ? ' current' : ''}`}
            onClick={() => goto(i)}
            aria-current={i === ip.current}
            title={kindOf(p.type)?.nameKo}
          >
            <span className="num">{i + 1}</span> {kindOf(p.type)?.nameKo}
          </button>
        ))}
      </nav>

      <PuzzlePlayer
        key={cur.recId}
        kind={kind}
        rec={rec}
        progress={cur}
        onProgress={setProgress}
        scoreText={score ? `이 문제 ${score.score}점 (시간 −${score.timePenalty}, 힌트 −${score.hintPenalty}, 오답 −${score.wrongPenalty})` : undefined}
        footer={
          <div className="actions">
            {ni >= 0 ? (
              <button className="btn primary" onClick={() => goto(ni)}>다음 문제 →</button>
            ) : (
              <button className="btn primary" onClick={end}>결과 보기</button>
            )}
          </div>
        }
      />

      <div className="round-end">
        {confirmEnd ? (
          <span className="inline-confirm">
            남은 {ip.puzzles.length - doneN}문제는 0점으로 처리돼요.
            <button className="btn small danger" onClick={end}>라운드 끝내기</button>
            <button className="btn small" onClick={() => setConfirmEnd(false)}>계속</button>
          </span>
        ) : (
          doneN < ip.puzzles.length && <button className="btn ghost small" onClick={() => setConfirmEnd(true)}>라운드 끝내기</button>
        )}
      </div>
    </div>
  );
}
