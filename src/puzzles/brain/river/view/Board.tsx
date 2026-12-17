import { useState } from 'react';
import type { BoardProps } from '../../../registry';
import { Meta, Prompt } from '../../common/view/parts';
import { bankName, countWord, crossProblem, planLines, vesselOf } from '../logic';
import type { RiverPuzzle, RiverState } from '../types';
import './river.css';

export default function RiverBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as RiverPuzzle;
  const st = state as RiverState;
  const [reason, setReason] = useState<string | null>(null);
  const hl = new Set(hintMark?.cells ?? []);
  const bankHl = new Set(hintMark?.units ?? []);
  const bridge = p.kind === 'bridge';
  const vessel = vesselOf(p);
  const n = p.entities.length;
  const sideOf = (i: number) => ((st.right >> i) & 1) as 0 | 1;
  const done = st.right === (1 << n) - 1;

  const tapEntity = (i: number) => {
    if (readOnly) return;
    if (st.load.includes(i)) { setReason(null); dispatch({ t: 'load', e: i }); return; }
    if (sideOf(i) !== st.side) {
      setReason(`${p.entities[i].name}: ${bridge ? '손전등' : vessel} 반대쪽에 있어요.`);
      return;
    }
    if (st.load.length >= p.capacity) {
      setReason(`${bridge ? '다리는' : `${vessel}에는`} 한 번에 ${countWord(p.capacity)}까지만 ${bridge ? '건널' : '탈'} 수 있어요.`);
      return;
    }
    setReason(null);
    dispatch({ t: 'load', e: i });
  };
  const cross = () => {
    if (readOnly) return;
    const why = crossProblem(p, st.right, st.side, st.load);
    if (why) { setReason(why); return; }
    setReason(null);
    dispatch({ t: 'cross' });
  };
  const undo = () => { setReason(null); onUndo(); };

  const chip = (i: number) => {
    const e = p.entities[i];
    const attrs: string[] = [];
    if (e.weight !== undefined) attrs.push(`${e.weight}kg`);
    if (e.time !== undefined) attrs.push(`${e.time}분`);
    const canTap = !readOnly && !done && (st.load.includes(i) || sideOf(i) === st.side);
    return (
      <button
        key={i}
        type="button"
        className={`bp-token river-chip${st.load.includes(i) ? ' on' : ''}${hl.has(i) ? ' hint' : ''}${canTap ? '' : ' far'}`}
        onClick={() => tapEntity(i)}
        disabled={readOnly}
        aria-pressed={st.load.includes(i)}
      >
        <span>{e.name}</span>
        {attrs.length > 0 && <span className="river-attr num">{attrs.join(' · ')}</span>}
        {!bridge && e.rower && <span className="river-oar" title="노를 저을 수 있음" aria-label="노 젓기 가능">노</span>}
      </button>
    );
  };

  const bank = (side: 0 | 1) => {
    const here = p.entities.map((_, i) => i).filter((i) => sideOf(i) === side && !st.load.includes(i));
    const active = st.side === side;
    return (
      <div className={`river-bank${active ? ' active' : ''}${bankHl.has(side ? 'right' : 'left') ? ' hint' : ''}`}>
        <div className="river-bank-label">
          {bankName(p, side)}
          {active && <span className="river-here">{bridge ? '손전등' : vessel} 있음</span>}
        </div>
        <div className="river-chips">{here.length ? here.map(chip) : <span className="river-empty">비어 있음</span>}</div>
      </div>
    );
  };

  const counter = bridge
    ? <><span className="num">시간 {st.cost}분</span> / <span className="num">제한 {p.limit}분</span> · <span className="num">{st.log.length}번 건넘</span></>
    : <><span className="num">이동 {st.cost}</span> / <span className="num">최소 {p.limit}</span></>;
  const over = st.cost > p.limit;

  return (
    <div className="bp-board">
      <Prompt text={`**${p.title}**\n${p.story}`} />
      <div className="river-stage">
        {bank(0)}
        <div className={`river-water side${st.side}`}>
          <div className="river-boat">
            <span className="river-boat-label">{bridge ? '다리 위' : vessel}</span>
            <div className="river-chips">
              {st.load.length ? st.load.map(chip) : <span className="river-empty">{readOnly ? '' : '이쪽 이를 눌러 태우세요'}</span>}
            </div>
          </div>
          {!readOnly && (
            <button type="button" className="btn primary river-go" onClick={cross} disabled={done}>
              건너기 {st.side === 0 ? '↓' : '↑'}
            </button>
          )}
        </div>
        {bank(1)}
      </div>
      {reason && !readOnly && <div className="river-reason" role="alert">{reason}</div>}
      <div className="river-bar">
        <Meta><span className={over ? 'river-over' : ''}>{counter}</span>{over && <span className="river-over"> · 제한을 넘었어요</span>}</Meta>
        {!readOnly && <button type="button" className="btn small" onClick={undo} disabled={!canUndo}>되돌리기</button>}
      </div>
      {st.log.length > 0 && (
        <details className="river-log" open={readOnly}>
          <summary>{readOnly ? `최적 풀이 (${bridge ? `${p.limit}분` : `${p.limit}번`})` : `지난 이동 ${st.log.length}번`}</summary>
          <ol>{planLines(p, st.log).map((l) => <li key={l} className="num">{l.replace(/^\d+\. /, '')}</li>)}</ol>
        </details>
      )}
    </div>
  );
}
