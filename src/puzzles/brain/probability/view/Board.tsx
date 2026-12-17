import type { BoardProps } from '../../../registry';
import type { AnswerState } from '../../common/answer';
import { AnswerField, Meta, Prompt, Stage } from '../../common/view/parts';
import type { Figure, ProbPuzzle } from '../types';
import './probability.css';

const C = 44; // 칸 크기
const PAD = 26;

function GridFigure({ f }: { f: Figure }) {
  const W = f.w * C + PAD * 2;
  const H = f.h * C + PAD * 2;
  const X = (x: number) => PAD + x * C;
  const Y = (y: number) => PAD + (f.h - y) * C;
  return (
    <svg className="prob-grid" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`가로 ${f.w}칸, 세로 ${f.h}칸 바둑판 길`}>
      {Array.from({ length: f.w + 1 }, (_, i) => (
        <line key={`v${i}`} x1={X(i)} y1={Y(0)} x2={X(i)} y2={Y(f.h)} />
      ))}
      {Array.from({ length: f.h + 1 }, (_, j) => (
        <line key={`h${j}`} x1={X(0)} y1={Y(j)} x2={X(f.w)} y2={Y(j)} />
      ))}
      <circle className="prob-pt" cx={X(0)} cy={Y(0)} r={4} />
      <circle className="prob-pt" cx={X(f.w)} cy={Y(f.h)} r={4} />
      <text x={X(0) - 8} y={Y(0) + 18} className="prob-label">A</text>
      <text x={X(f.w) + 2} y={Y(f.h) - 10} className="prob-label">B</text>
      {f.via && (
        <g>
          <circle className="prob-pt accent" cx={X(f.via[0])} cy={Y(f.via[1])} r={5} />
          <text x={X(f.via[0]) + 7} y={Y(f.via[1]) - 7} className="prob-label accent">P</text>
        </g>
      )}
      {f.block && (
        <g className="prob-block">
          <circle cx={X(f.block[0])} cy={Y(f.block[1])} r={9} />
          <line x1={X(f.block[0]) - 5} y1={Y(f.block[1]) - 5} x2={X(f.block[0]) + 5} y2={Y(f.block[1]) + 5} />
          <line x1={X(f.block[0]) - 5} y1={Y(f.block[1]) + 5} x2={X(f.block[0]) + 5} y2={Y(f.block[1]) - 5} />
          <text x={X(f.block[0]) + 11} y={Y(f.block[1]) - 9} className="prob-label">X</text>
        </g>
      )}
    </svg>
  );
}

export default function ProbabilityBoard({ rec, state, dispatch, readOnly }: BoardProps) {
  const p = rec.puzzle as ProbPuzzle;
  const st = state as AnswerState;
  const form =
    p.form === 'int'
      ? p.unit === '원'
        ? '원 단위의 정수로 답하세요. 손해이면 앞에 -를 붙이세요.'
        : '정수로 답하세요.'
      : '분수로 답하세요 (예: 3/8). 약분하지 않아도 되고, 나누어떨어지면 소수나 %도 괜찮아요.';
  return (
    <div className="bp-board">
      <Prompt text={p.text} />
      {p.figure?.kind === 'grid' && (
        <Stage>
          <GridFigure f={p.figure} />
        </Stage>
      )}
      <AnswerField
        value={st.value}
        onChange={(value) => dispatch({ t: 'answer', value })}
        readOnly={readOnly}
        placeholder={p.form === 'int' ? '예: 24' : '예: 5/36'}
        inputMode={p.form === 'int' && p.unit !== '원' ? 'numeric' : 'text'}
        suffix={p.form === 'int' ? (p.unit ?? '가지') : undefined}
      />
      <Meta>{form}</Meta>
    </div>
  );
}
