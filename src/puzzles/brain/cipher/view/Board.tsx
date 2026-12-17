import type { BoardProps } from '../../../registry';
import type { AnswerState } from '../../common/answer';
import { AnswerField, Prompt } from '../../common/view/parts';
import type { CipherPuzzle } from '../types';
import './cipher.css';

export default function CipherBoard({ rec, state, dispatch, readOnly }: BoardProps) {
  const p = rec.puzzle as CipherPuzzle;
  const st = state as AnswerState;
  const lead = p.lang === 'en'
    ? '아래 영어 낱말들은 모두 **같은 규칙**으로 암호가 되었어요. 규칙을 찾아 마지막 암호를 원래 낱말로 풀어 보세요.'
    : '아래 낱말들은 모두 **같은 규칙**으로 암호가 되었어요. 규칙을 찾아 마지막 암호를 원래 낱말로 풀어 보세요.';
  return (
    <div className="bp-board cipher">
      <Prompt text={lead} />
      <table className={`cipher-table${p.lang === 'ko' ? ' ko' : ''}`}>
        <thead>
          <tr>
            <th scope="col">원문</th>
            <th aria-hidden="true" />
            <th scope="col">암호</th>
          </tr>
        </thead>
        <tbody>
          {p.examples.map(([a, b], i) => (
            <tr key={i}>
              <td className="cipher-word">{a}</td>
              <td className="cipher-arrow" aria-hidden="true">→</td>
              <td className="cipher-word">{b}</td>
            </tr>
          ))}
          <tr className="cipher-q">
            <td className="cipher-word cipher-unknown">?</td>
            <td className="cipher-arrow" aria-hidden="true">→</td>
            <td className="cipher-word">{p.question}</td>
          </tr>
        </tbody>
      </table>
      <AnswerField
        value={st.value}
        onChange={(value) => dispatch({ t: 'answer', value })}
        readOnly={readOnly}
        placeholder={p.lang === 'en' ? '영어 낱말 (예: APPLE)' : '한글 낱말'}
        label="원문"
      />
    </div>
  );
}
