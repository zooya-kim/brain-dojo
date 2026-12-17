/** 문제를 푸는 중에 기법 설명을 화면 위로 띄운다 (라운드를 떠나지 않음) */
import { useEffect } from 'react';
import { TechniqueArticle } from './TechniqueArticle';

export function TechniqueSheet({ id, onClose }: { id: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="기법 설명" onClick={(e) => e.stopPropagation()}>
        <button className="sheet-close" onClick={onClose} aria-label="닫기">✕</button>
        <TechniqueArticle id={id} showPracticeLink={false} />
      </div>
    </div>
  );
}
