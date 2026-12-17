/**
 * 두뇌 퍼즐 화면 공통 조각. 디자인 규칙: 얇은 1px 선, 면 채우기 최소, 포인트 색(--accent) 하나.
 * 쓸 수 있는 CSS 변수: --bg --hover --line --line-strong --text --muted --faint --accent --accent-soft --ok --danger
 */
import { type ReactNode, useEffect, useRef } from 'react';
import './brain.css';

/** 문제 글. 줄바꿈(\n)은 문단, **굵게** 지원 */
export function Prompt({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="bp-prompt">
      {text.split('\n').filter(Boolean).map((line, i) => (
        <p key={i}>
          {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith('**') ? <b key={j}>{part.slice(2, -2)}</b> : <span key={j}>{part}</span>,
          )}
        </p>
      ))}
      {children}
    </div>
  );
}

/** 테두리 있는 무대(그림·판을 담는 영역) */
export function Stage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`bp-stage${className ? ` ${className}` : ''}`}>{children}</div>;
}

/** 답 입력칸 */
export function AnswerField({
  value, onChange, readOnly, placeholder, inputMode = 'text', label = '답', suffix, autoFocus = true,
}: {
  value: string;
  onChange: (v: string) => void;
  readOnly: boolean;
  placeholder?: string;
  inputMode?: 'text' | 'numeric' | 'decimal';
  label?: string;
  suffix?: string;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // 휴대폰에서 화면이 자판에 가려지지 않도록, 넓은 화면에서만 자동 포커스
    if (autoFocus && !readOnly && window.matchMedia('(min-width: 700px)').matches) ref.current?.focus();
  }, [autoFocus, readOnly]);
  return (
    <label className="bp-answer">
      <span className="bp-answer-label">{label}</span>
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        readOnly={readOnly}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="num"
      />
      {suffix && <span className="bp-answer-suffix">{suffix}</span>}
    </label>
  );
}

/** 보기 고르기. 보기 내용은 render 로 그린다 */
export function ChoiceGrid({
  count, selected, onSelect, render, readOnly, columns = 4, labels = true,
}: {
  count: number;
  selected: number | null;
  onSelect: (i: number) => void;
  render: (i: number) => ReactNode;
  readOnly: boolean;
  columns?: number;
  /** 보기 번호(①②…) 표시 */
  labels?: boolean;
}) {
  return (
    <div className="bp-choices" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${Math.floor(560 / columns)}px, 1fr))` }}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          className={`bp-choice${selected === i ? ' on' : ''}`}
          onClick={() => !readOnly && onSelect(i)}
          aria-pressed={selected === i}
          disabled={readOnly && selected !== i}
        >
          {labels && <span className="bp-choice-no num">{i + 1}</span>}
          <span className="bp-choice-body">{render(i)}</span>
        </button>
      ))}
    </div>
  );
}

/** 작은 안내 줄 (남은 횟수 등) */
export function Meta({ children }: { children: ReactNode }) {
  return <div className="bp-meta">{children}</div>;
}
