import type { BoardProps } from '../../../registry';
import { Meta, Prompt } from '../../common/view/parts';
import { cellName } from '../logic';
import type { LightsPuzzle, LightsState } from '../types';
import './lights.css';

function intro(p: LightsPuzzle): string {
  const parts: string[] = [];
  if (p.mode === 'x') parts.push('이 판은 칸을 누르면 그 칸과 **대각선 네 칸**의 불이 바뀝니다 (상하좌우는 그대로).');
  else parts.push('칸을 누르면 그 칸과 **위·아래·왼쪽·오른쪽** 칸의 불이 바뀝니다.');
  if (p.states === 3) parts.push('불은 **3단계**예요: 꺼짐 → 약하게 → 밝게 → 꺼짐. 누를 때마다 한 단계씩 바뀝니다.');
  parts.push('불을 모두 끄세요.');
  return parts.join('\n');
}

export default function LightsBoard({ rec, state, dispatch, onUndo, canUndo, hintMark, readOnly }: BoardProps) {
  const p = rec.puzzle as LightsPuzzle;
  const st = state as LightsState;
  const hl = new Set(hintMark?.cells ?? []);
  const focus = hintMark?.cells?.length === 1 ? hintMark.cells[0] : -1;
  const pressCount = new Map<number, number>();
  for (const i of st.presses) pressCount.set(i, (pressCount.get(i) ?? 0) + 1);
  const used = st.presses.length;
  return (
    <div className="bp-board">
      <Prompt text={intro(p)} />
      <div className="lights-wrap">
        <div className="lights-grid" style={{ gridTemplateColumns: `repeat(${p.size}, 1fr)`, maxWidth: p.size * 68 }}>
          {st.board.map((v, i) => {
            const lv = v === 0 ? 'off' : v === p.states - 1 ? 'on' : 'mid';
            const cls = `lights-cell ${lv}${hl.has(i) ? (i === focus ? ' hint-focus' : ' hint-area') : ''}`;
            const label = `${cellName(p.size, i)} ${v === 0 ? '꺼짐' : lv === 'mid' ? '약하게 켜짐' : '켜짐'}`;
            return (
              <button key={i} type="button" className={cls} aria-label={label} disabled={readOnly}
                onClick={() => !readOnly && dispatch({ t: 'press', i })}>
                {readOnly && pressCount.has(i) && <span className="lights-mark num">{pressCount.get(i)! > 1 ? `×${pressCount.get(i)}` : '•'}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="lights-bar">
        <Meta>
          <span className="num">누름 {used}</span> · <span className="num">최소 {p.minPresses}</span>
          {!readOnly && used > p.minPresses && <span className="lights-over"> (최소보다 많아요)</span>}
        </Meta>
        {!readOnly && <button type="button" className="btn small" onClick={onUndo} disabled={!canUndo}>되돌리기</button>}
      </div>
      {readOnly && <Meta>점 표시(•)는 최소 풀이에서 누르는 칸이에요.</Meta>}
    </div>
  );
}
