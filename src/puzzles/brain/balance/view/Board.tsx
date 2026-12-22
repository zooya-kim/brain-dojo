import { useState } from 'react';
import type { BoardProps } from '../../../registry';
import { Meta, Prompt } from '../../common/view/parts';
import { needsDir } from '../kind';
import { coinLabel, outcomeText, total } from '../logic';
import type { BalancePuzzle, BalanceState, Outcome } from '../types';
import './balance.css';

function intro(p: BalancePuzzle): string {
  const ref = p.refs ? `\n진짜임이 확실한 **기준 동전**이 ${p.refs === 1 ? '1개' : `${p.refs}개`} 더 있어요. 저울에 함께 올릴 수 있어요.` : '';
  if (p.fakes === 2) {
    return `동전 ${p.n}개 중 **2개가 가짜**예요. 두 가짜는 똑같이 진짜보다 무거워요.${ref}\n어떤 결과가 나와도 저울질 **${p.weighings}번** 안에 가짜 2개를 모두 찾을 수 있게 달아 보세요.`;
  }
  const how = p.fake === 'heavy' ? '진짜보다 **무거워요**' : p.fake === 'light' ? '진짜보다 **가벼워요**' : '진짜보다 무거운지 가벼운지 **몰라요**';
  const dir = needsDir(p) ? ' 가짜가 무거운지 가벼운지도 맞혀야 해요.' : p.fake === 'unknown' ? ' 무거운지 가벼운지는 맞히지 않아도 돼요.' : '';
  return `동전 ${p.n}개 중 1개가 가짜이고, 가짜는 ${how}.${ref}\n어떤 결과가 나와도 저울질 **${p.weighings}번** 안에 가짜를 찾을 수 있게 달아 보세요.${dir}`;
}

function Scale({ left, right, tilt, labels }: { left: number; right: number; tilt: Outcome | null; labels: [string, string] }) {
  const deg = tilt === 'L' ? -9 : tilt === 'R' ? 9 : 0;
  const rad = (deg * Math.PI) / 180;
  const cx = 150, cy = 40, arm = 100;
  const lx = cx - arm * Math.cos(rad), ly = cy - arm * Math.sin(rad);
  const rx = cx + arm * Math.cos(rad), ry = cy + arm * Math.sin(rad);
  const pan = (x: number, y: number, n: number, label: string) => (
    <g>
      <line x1={x} y1={y} x2={x - 26} y2={y + 34} />
      <line x1={x} y1={y} x2={x + 26} y2={y + 34} />
      <path d={`M ${x - 34} ${y + 34} Q ${x} ${y + 50} ${x + 34} ${y + 34} Z`} />
      <text x={x} y={y + 30} className="balance-svg-n">{n ? `${n}개` : ''}</text>
      <text x={x} y={y + 68} className="balance-svg-label">{label}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 300 150" className="balance-svg" role="img" aria-label={tilt ? outcomeText(tilt) : '저울'}>
      <path d={`M ${cx} ${cy} L ${cx - 22} 140 L ${cx + 22} 140 Z`} className="balance-svg-stand" />
      <line x1={lx} y1={ly} x2={rx} y2={ry} className="balance-svg-beam" />
      <circle cx={cx} cy={cy} r={4} />
      {pan(lx, ly, left, labels[0])}
      {pan(rx, ry, right, labels[1])}
    </svg>
  );
}

export default function BalanceBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as BalancePuzzle;
  const st = state as BalanceState;
  const [mode, setMode] = useState<'weigh' | 'pick'>('weigh');
  const hl = new Set(hintMark?.cells ?? []);
  const used = st.history.length;
  const leftCoins = st.pans.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0);
  const rightCoins = st.pans.map((v, i) => (v === 2 ? i : -1)).filter((i) => i >= 0);
  const empty = !leftCoins.length && !rightCoins.length;
  const last = st.history[used - 1];
  const showLast = empty && last;
  const shownL = showLast ? last.left : leftCoins;
  const shownR = showLast ? last.right : rightCoins;
  const lab = (xs: number[]) => {
    const names = xs.map((i) => coinLabel(p, i));
    return names.length > 6 ? `${names.slice(0, 5).join(' ')} …` : names.join(' ') || '비어 있음';
  };
  const canWeigh = !readOnly && used < p.weighings && leftCoins.length > 0 && leftCoins.length === rightCoins.length;
  const pickMode = readOnly || mode === 'pick' || used >= p.weighings;

  const tap = (i: number) => {
    if (readOnly) return;
    if (pickMode) { if (i < p.n) dispatch({ t: 'pick', i }); }
    else dispatch({ t: 'cycle', i });
  };

  return (
    <div className="bp-board">
      <Prompt text={intro(p)} />

      <div className="balance-stage">
        <Scale left={shownL.length} right={shownR.length} tilt={showLast ? last.result : null} labels={[lab(shownL), lab(shownR)]} />
        <div className="balance-caption" aria-live="polite">
          {showLast ? <>{used}번째 결과: <b>{outcomeText(last.result)}</b></> : empty ? '동전을 눌러 접시에 올리세요' : `왼쪽 ${leftCoins.length}개 · 오른쪽 ${rightCoins.length}개`}
        </div>
      </div>

      {!readOnly && (
        <div className="balance-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!pickMode} className={`balance-tab${!pickMode ? ' on' : ''}`}
            onClick={() => setMode('weigh')} disabled={used >= p.weighings}>저울에 올리기</button>
          <button type="button" role="tab" aria-selected={pickMode} className={`balance-tab${pickMode ? ' on' : ''}`}
            onClick={() => setMode('pick')}>가짜 고르기</button>
        </div>
      )}

      <div className="balance-coins">
        {Array.from({ length: total(p) }, (_, i) => {
          const pos = st.pans[i];
          const picked = st.pick.includes(i);
          const ref = i >= p.n;
          const cls = [
            'balance-coin',
            ref ? 'ref' : '',
            !pickMode && pos === 1 ? 'left' : '',
            !pickMode && pos === 2 ? 'right' : '',
            pickMode && picked ? 'picked' : '',
            hl.has(i) ? 'hint' : '',
          ].filter(Boolean).join(' ');
          return (
            <button key={i} type="button" className={cls} onClick={() => tap(i)} disabled={readOnly || (pickMode && ref)}
              aria-label={`${ref ? '기준 동전' : `${i + 1}번 동전`}${pos === 1 ? ', 왼쪽 접시' : pos === 2 ? ', 오른쪽 접시' : ''}${picked ? ', 가짜로 고름' : ''}`}>
              <span className="num">{coinLabel(p, i)}</span>
              {!pickMode && pos > 0 && <small>{pos === 1 ? '왼' : '오'}</small>}
            </button>
          );
        })}
      </div>

      {!pickMode && (
        <div className="balance-actions">
          <button type="button" className="btn primary" onClick={() => dispatch({ t: 'weigh' })} disabled={!canWeigh}>저울에 달기</button>
          <button type="button" className="btn small" onClick={() => dispatch({ t: 'clear' })} disabled={empty}>모두 내리기</button>
          {!empty && leftCoins.length !== rightCoins.length && <Meta>양쪽 동전 수가 같아야 달 수 있어요.</Meta>}
        </div>
      )}

      {pickMode && (
        <div className="balance-answer">
          <Meta>
            {p.fakes === 2 ? '가짜 2개' : '가짜'}: <b className="num">{st.pick.length ? st.pick.map((i) => `${coinLabel(p, i)}번`).join(', ') : '아직 고르지 않음'}</b>
            {!readOnly && ' — 동전을 눌러 고르고 ‘정답 확인’을 누르세요.'}
          </Meta>
          {needsDir(p) && (
            <div className="balance-dir">
              {(['heavy', 'light'] as const).map((d) => (
                <button key={d} type="button" className={`bp-token${st.dir === d ? ' on' : ''}`} disabled={readOnly}
                  onClick={() => dispatch({ t: 'dir', d })} aria-pressed={st.dir === d}>{d === 'heavy' ? '무거움' : '가벼움'}</button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="balance-bar">
        <Meta><span className="num">저울질 {used} / {p.weighings}</span>{used >= p.weighings && !readOnly && ' · 이제 가짜를 고르세요'}</Meta>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>

      {used > 0 && (
        <ol className="balance-history">
          {st.history.map((w, k) => (
            <li key={k} className="num">
              <span>{w.left.map((i) => coinLabel(p, i)).join('·')}</span>
              <span className="balance-vs">vs</span>
              <span>{w.right.map((i) => coinLabel(p, i)).join('·')}</span>
              <span className="balance-res">→ {outcomeText(w.result)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
