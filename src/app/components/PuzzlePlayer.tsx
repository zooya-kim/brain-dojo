/**
 * 한 문제를 푸는 화면 조각: 판, 규칙(접기), 힌트 3단계, 정답 확인, 포기.
 * 진행 상태(조작 기록·힌트·오답)는 부모가 들고 있고 onProgress 로 바뀐 값을 받는다.
 */
import { Suspense, useMemo, useState } from 'react';
import { config } from '../../core/config';
import type { Hint, PuzzleRecord } from '../../core/types';
import type { PuzzleKind } from '../../puzzles/registry';
import { techniqueInfo } from '../../puzzles/sudoku/techniqueInfo';
import type { PuzzleProgress } from '../store/progress';
import { TechniqueSheet } from './TechniqueSheet';

interface Props {
  kind: PuzzleKind;
  rec: PuzzleRecord;
  progress: PuzzleProgress;
  onProgress: (p: PuzzleProgress) => void;
  /** 정답을 맞힌 뒤 보여 줄 점수 문구 */
  scoreText?: string;
  footer?: React.ReactNode;
}

export function PuzzlePlayer({ kind, rec, progress, onProgress, scoreText, footer }: Props) {
  const [hint, setHint] = useState<{ hint: Hint; level: number } | null>(null);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'bad' | 'info' } | null>(null);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [sheet, setSheet] = useState<string | null>(null);
  const finished = progress.status !== 'active';

  const state = useMemo(() => {
    let s = kind.model.init(rec);
    for (const m of progress.moves) s = kind.model.apply(s, m, rec);
    return s;
  }, [kind, rec, progress.moves]);
  const shown = progress.status === 'gaveup' ? kind.model.solved(rec) : state;

  const dispatch = (move: unknown) => {
    if (finished) return;
    const next = kind.model.apply(state, move, rec);
    if (next === state) return;
    const moves = [...progress.moves, move];
    const auto = progress.autoCandidates || (move as { t?: string }).t === 'autofill';
    setHint(null);
    setMsg(null);
    // autoCheck=false 인 퍼즐(답 입력·보기 고르기)은 '정답 확인'을 눌러야 채점한다
    const solved = kind.autoCheck !== false && kind.model.check(rec, next).correct;
    onProgress({ ...progress, moves, autoCandidates: auto, status: solved ? 'solved' : 'active' });
    if (solved) setMsg({ text: '정답이에요!', tone: 'ok' });
  };

  const undo = () => {
    if (finished || !progress.moves.length) return;
    setHint(null);
    onProgress({ ...progress, moves: progress.moves.slice(0, -1) });
  };

  const askHint = () => {
    const h = kind.hints.next(rec, state);
    if (!h) {
      const done = kind.model.check(rec, state).complete;
      setMsg({
        text: done ? '판을 다 채웠어요. ‘정답 확인’을 눌러 보세요.' : '지금 판에서는 더 알려 줄 수 있는 한 수가 없어요.',
        tone: 'info',
      });
      return;
    }
    setHint({ hint: h, level: 1 });
    onProgress({ ...progress, hintLevels: [...progress.hintLevels, 1] });
  };
  const moreHint = () => {
    if (!hint || hint.level >= 3) return;
    const level = hint.level + 1;
    setHint({ ...hint, level });
    onProgress({ ...progress, hintLevels: [...progress.hintLevels, level] });
  };

  const check = () => {
    const r = kind.model.check(rec, state);
    if (r.correct) {
      onProgress({ ...progress, status: 'solved' });
      setMsg({ text: '정답이에요!', tone: 'ok' });
    } else if (!r.complete) {
      setMsg({ text: '아직 다 채우지 않았어요. (오답으로 세지 않아요)', tone: 'info' });
    } else {
      onProgress({ ...progress, wrong: progress.wrong + 1 });
      setMsg({ text: `틀린 곳이 있어요. 오답 ${progress.wrong + 1}회 (−${config.penalties.wrong}점)`, tone: 'bad' });
    }
  };

  const giveUp = () => {
    setConfirmGiveUp(false);
    setHint(null);
    onProgress({ ...progress, status: 'gaveup' });
    setMsg({ text: '정답을 공개했어요. 이 문제는 0점입니다.', tone: 'info' });
  };

  const costs = config.penalties.hintLevels;
  const mark = hint ? (hint.level === 1 ? hint.hint.level1.mark : hint.level === 2 ? hint.hint.level2.mark : hint.hint.level3.mark) : null;
  const techId = hint?.hint.level2.techniqueId;
  const tech = techId ? techniqueInfo(techId) : undefined;
  const reveal = finished ? kind.reveal?.(rec) : undefined;

  return (
    <div className="player">
      <details className="rules">
        <summary>{kind.nameKo} 규칙</summary>
        <ul>{kind.rulesKo.map((r) => <li key={r}>{r}</li>)}</ul>
      </details>

      <Suspense fallback={<div className="loading">판을 불러오는 중…</div>}>
        <kind.View
          rec={rec}
          state={shown}
          dispatch={dispatch}
          onUndo={undo}
          canUndo={!finished && progress.moves.length > 0}
          hintMark={finished ? null : mark}
          readOnly={finished}
        />
      </Suspense>

      {msg && <div className={`msg ${msg.tone}`} role="status">{msg.text}{progress.status === 'solved' && scoreText ? ` ${scoreText}` : ''}</div>}
      {reveal && <div className="msg info">{reveal}</div>}
      {finished && rec.explanation && <div className="explain">{rec.explanation}</div>}

      {hint && !finished && (
        <div className="hint-panel" aria-live="polite">
          <div className="hint-row"><b>힌트 1</b> {hint.hint.level1.text}</div>
          {hint.level >= 2 && (
            <div className="hint-row">
              <b>힌트 2</b> {hint.hint.level2.text}{' '}
              {tech && <button className="link" onClick={() => setSheet(tech.id)}>‘{tech.name}’ 설명 보기 →</button>}
            </div>
          )}
          {hint.level >= 3 && (
            <div className="hint-row">
              <b>힌트 3</b> {hint.hint.level3.text}{' '}
              {hint.hint.level3.apply !== undefined && (
                <button className="btn small primary" onClick={() => dispatch(hint.hint.level3.apply)}>적용하기</button>
              )}
            </div>
          )}
          <div className="hint-actions">
            {hint.level < 3 && (
              <button className="btn small" onClick={moreHint}>다음 단계 보기 (−{costs[hint.level]}점)</button>
            )}
            <button className="btn small ghost" onClick={() => setHint(null)}>닫기</button>
          </div>
        </div>
      )}

      {!finished ? (
        <div className="actions">
          <button className="btn" onClick={hint ? moreHint : askHint} disabled={!!hint && hint.level >= 3}>
            힌트 {hint ? `${hint.level}/3` : `(−${costs[0]}점)`}
          </button>
          <button className="btn primary" onClick={check}>정답 확인</button>
          {confirmGiveUp ? (
            <span className="inline-confirm">
              포기하면 0점이에요.
              <button className="btn small danger" onClick={giveUp}>포기</button>
              <button className="btn small" onClick={() => setConfirmGiveUp(false)}>계속 풀기</button>
            </span>
          ) : (
            <button className="btn ghost" onClick={() => setConfirmGiveUp(true)}>포기</button>
          )}
        </div>
      ) : (
        footer
      )}
      {sheet && <TechniqueSheet id={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}
