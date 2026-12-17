import { useId } from 'react';
import type { BoardProps } from '../../../registry';
import type { AnswerState } from '../../common/answer';
import { AnswerField, ChoiceGrid, Prompt, Stage } from '../../common/view/parts';
import { describeCell } from '../matrix';
import type { Cell, SeqPuzzle } from '../types';
import './sequence.css';

const POS: [number, number][][] = [
  [],
  [[30, 30]],
  [[18, 30], [42, 30]],
  [[30, 18], [17, 41], [43, 41]],
  [[18, 18], [42, 18], [18, 42], [42, 42]],
  [[15, 15], [45, 15], [30, 30], [15, 45], [45, 45]],
];
const R = [5, 7.5, 10];

function Shape({ shape, cx, cy, r, fill }: { shape: number; cx: number; cy: number; r: number; fill: string }) {
  const pts = (k: number, rot: number) =>
    Array.from({ length: k }, (_, i) => {
      const a = rot + (i * 2 * Math.PI) / k;
      return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
    }).join(' ');
  if (shape === 0) return <circle cx={cx} cy={cy} r={r * 0.9} fill={fill} />;
  if (shape === 1) return <rect x={cx - r * 0.8} y={cy - r * 0.8} width={r * 1.6} height={r * 1.6} fill={fill} />;
  if (shape === 2) return <polygon points={pts(3, -Math.PI / 2).replace(/,([\d.]+)/g, (_m, y) => `,${(Number(y) + r * 0.15).toFixed(2)}`)} fill={fill} />;
  if (shape === 3) return <polygon points={pts(4, -Math.PI / 2)} fill={fill} />;
  return <polygon points={pts(5, -Math.PI / 2)} fill={fill} />;
}

/** 칸 하나 (60×60 좌표) */
function CellArt({ c, hatch }: { c: Cell; hatch: string }) {
  const pos = POS[c.count] ?? [];
  const scale = c.count === 1 ? 1.6 : c.count <= 3 ? 1.15 : 0.85;
  const r = R[c.size] * scale;
  const fill = c.fill === 0 ? 'none' : c.fill === 1 ? `url(#${hatch})` : 'currentColor';
  return (
    <g className="seq-art">
      {pos.map(([x, y], i) => (
        <Shape key={i} shape={c.shape} cx={x} cy={y} r={r} fill={fill} />
      ))}
    </g>
  );
}

function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={id} width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="3.5" stroke="currentColor" strokeWidth="1.1" />
      </pattern>
    </defs>
  );
}

function Matrix({ p, mark, hatch }: { p: Extract<SeqPuzzle, { kind: 'matrix' }>; mark: Set<number>; hatch: string }) {
  const S = 60;
  const G = 8;
  const W = 3 * S + 2 * G;
  return (
    <svg className="seq-matrix" viewBox={`-1 -1 ${W + 2} ${W + 2}`} width={W * 1.35} role="img" aria-label="3×3 그림 행렬">
      <Hatch id={hatch} />
      {p.cells.map((c, i) => {
        const x = (i % 3) * (S + G);
        const y = Math.floor(i / 3) * (S + G);
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <rect className={`seq-cell${mark.has(i) ? ' mark' : ''}${c ? '' : ' blank'}`} x={0} y={0} width={S} height={S} rx={3} />
            {c ? (
              <CellArt c={c} hatch={hatch} />
            ) : (
              <text x={S / 2} y={S / 2 + 8} textAnchor="middle" className="seq-q">?</text>
            )}
            {c && <title>{describeCell(c)}</title>}
          </g>
        );
      })}
    </svg>
  );
}

export default function SequenceBoard({ rec, state, dispatch, readOnly, hintMark }: BoardProps) {
  const p = rec.puzzle as SeqPuzzle;
  const st = state as AnswerState;
  const hatch = `seq-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const mark = new Set(hintMark?.cells ?? []);

  if (p.kind === 'matrix') {
    const sel = st.value === '' ? null : Number(st.value);
    return (
      <div className="bp-board">
        <Prompt text="가로줄마다 숨은 규칙을 찾아, **?** 칸에 들어갈 그림을 보기에서 고르세요." />
        <Stage>
          <Matrix p={p} mark={mark} hatch={hatch} />
        </Stage>
        <ChoiceGrid
          count={p.options.length}
          selected={sel}
          onSelect={(i) => dispatch({ t: 'answer', value: String(i) })}
          readOnly={readOnly}
          columns={4}
          render={(i) => (
            <svg className="seq-opt" viewBox="0 0 60 60" width={64} height={64} role="img" aria-label={describeCell(p.options[i])}>
              <Hatch id={`${hatch}-o${i}`} />
              <CellArt c={p.options[i]} hatch={`${hatch}-o${i}`} />
            </svg>
          )}
        />
      </div>
    );
  }

  const isSym = p.kind === 'sym';
  return (
    <div className="bp-board">
      <Prompt text={isSym ? '규칙을 찾아 **?** 에 들어갈 것을 쓰세요. 글자와 수가 함께 있으면 둘 다 써요.' : '규칙을 찾아 **?** 에 들어갈 수를 쓰세요.'} />
      <div className="seq-terms" role="list">
        {p.terms.map((t, i) => (
          <span key={i} role="listitem" className={`seq-term num${t === null ? ' blank' : ''}${mark.has(i) ? ' mark' : ''}`}>
            {t === null ? st.value.trim() || '?' : t}
          </span>
        ))}
      </div>
      <AnswerField
        value={st.value}
        onChange={(value) => dispatch({ t: 'answer', value })}
        readOnly={readOnly}
        placeholder={isSym ? (p.alphabet === 'ko' ? '예: ㅁ' : '예: K') : '예: 42'}
      />
    </div>
  );
}
