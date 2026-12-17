import { useMemo, useRef, type MouseEvent } from 'react';
import type { BoardProps } from '../../../registry';
import { Meta, Prompt, Stage } from '../../common/view/parts';
import { geometry, nearest, type Seg } from '../geom';
import { eqSymbols, eqText, movedCount, positionCount, toCfg } from '../logic';
import { condText } from '../texts';
import type { MatchMove, MatchPuzzle, MatchState } from '../types';
import './matchstick.css';

/** 선분을 양 끝에서 조금 줄인다 (이웃 개비와 붙어 보이지 않게) */
function inset(s: Seg, d: number): Seg {
  const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  const ux = (s.x2 - s.x1) / len, uy = (s.y2 - s.y1) / len;
  return { x1: s.x1 + ux * d, y1: s.y1 + uy * d, x2: s.x2 - ux * d, y2: s.y2 - uy * d };
}

function Stick({ s, className, dx = 0, dy = 0 }: { s: Seg; className?: string; dx?: number; dy?: number }) {
  const q = inset(s, 4);
  return (
    <g className={`ms-stick${className ? ` ${className}` : ''}`} transform={dx || dy ? `translate(${dx} ${dy})` : undefined}>
      <line x1={q.x1} y1={q.y1} x2={q.x2} y2={q.y2} />
      <circle cx={q.x1} cy={q.y1} r={4.2} />
    </g>
  );
}

function Slot({ s, className }: { s: Seg; className: string }) {
  const q = inset(s, 5);
  return <line className={className} x1={q.x1} y1={q.y1} x2={q.x2} y2={q.y2} />;
}

export default function MatchstickBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as MatchPuzzle;
  const st = state as MatchState;
  const g = useMemo(() => geometry(p), [p]);
  const svgRef = useRef<SVGSVGElement>(null);
  const total = positionCount(p);
  const placedSet = new Set(st.placed);
  const committed = st.held === null ? st.placed : [...st.placed, st.held];
  const moved = movedCount(p.sticks, committed);
  const canDrop = (pos: number) =>
    st.held !== null && !placedSet.has(pos) && (pos === st.held || movedCount(p.sticks, [...st.placed, pos]) <= p.k);
  const empties = Array.from({ length: total }, (_, i) => i).filter((i) => !placedSet.has(i));
  const droppable = st.held === null ? [] : empties.filter(canDrop);

  const send = (m: MatchMove) => dispatch(m);
  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    if (readOnly || !svgRef.current) return;
    const ctm = svgRef.current.getScreenCTM();
    if (!ctm) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const target = nearest(g, pt.x, pt.y, [...st.placed, ...droppable]);
    if (target < 0) return;
    if (placedSet.has(target)) send({ t: 'pick', pos: target });
    else send({ t: 'drop', pos: target });
  };

  const pattern = new Set(hintMark?.pattern ?? []);
  const place = new Set((hintMark?.place ?? []).map((x) => x.cell));
  const prompt = p.kind === 'eq'
    ? `성냥개비 **${p.k}개**를 옮겨 올바른 식을 만드세요.`
    : `성냥개비 **${p.k}개**를 옮겨 정사각형이 정확히 **${p.target}개**가 되게 하세요.\n크기가 다른 정사각형도 모두 세고, 어느 정사각형에도 속하지 않는 개비가 남으면 안 돼요.${p.cond ? ` **${condText(p.cond)}**` : ''}`;
  const label = p.kind === 'eq'
    ? `성냥개비 식: ${eqText(p.layout, eqSymbols(p.layout, toCfg(total, st.placed)))}`
    : `성냥개비 도형, 개비 ${st.placed.length}개`;

  return (
    <div className="bp-board">
      <Prompt text={prompt} />
      <Stage className="ms-stage">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${g.width} ${g.height}`}
          width={g.width * (p.kind === 'eq' ? 1.25 : 1.1)}
          className={`ms-svg${readOnly ? '' : ' live'}${st.held !== null ? ' holding' : ''}`}
          onClick={onClick}
          role="img"
          aria-label={label}
        >
          <rect x={0} y={0} width={g.width} height={g.height} fill="transparent" />
          {g.dots.map((d, i) => <circle key={`d${i}`} className="ms-dot" cx={d.x} cy={d.y} r={1.6} />)}
          {(hintMark?.cells ?? []).map((c) => {
            const b = g.boxes[c];
            return b ? <rect key={`b${c}`} className="ms-mark-box" x={b.x} y={b.y} width={b.w} height={b.h} rx={4} /> : null;
          })}
          {empties.map((i) => {
            if (i === st.held) return <Slot key={`e${i}`} s={g.segs[i]} className="ms-slot origin" />;
            if (place.has(i)) return <Slot key={`e${i}`} s={g.segs[i]} className="ms-slot hint" />;
            if (droppable.includes(i)) return <Slot key={`e${i}`} s={g.segs[i]} className="ms-slot" />;
            return null;
          })}
          {st.placed.map((i) => <Stick key={`s${i}`} s={g.segs[i]} className={pattern.has(i) ? 'hint' : undefined} />)}
          {st.held !== null && <Stick s={g.segs[st.held]} className="held" dx={-3} dy={-5} />}
        </svg>
      </Stage>
      <div className="ms-bar">
        <Meta>
          옮긴 개수 <b className="num">{moved}</b> / {p.k}
          {st.held !== null && <span className="ms-holding"> · 개비를 들고 있어요. 놓을 점선 자리를 누르세요.</span>}
        </Meta>
        {!readOnly && (
          <div className="ms-tools">
            <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>
            <button
              type="button"
              className="btn small ghost"
              onClick={() => send({ t: 'set', sticks: p.sticks })}
              disabled={moved === 0 && st.held === null}
            >
              처음으로
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
