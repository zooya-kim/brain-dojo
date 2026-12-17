/**
 * 풀이 타이머: 1초마다 지난 시간을 넘겨준다. 화면이 보일 때만 흐르고,
 * 잠자기·백그라운드에서 돌아온 큰 간격(5초 넘음)은 버린다 (iPhone 사파리 대응).
 */
import { useEffect, useRef } from 'react';

export function usePlayTimer(onTick: (dtMs: number) => void, deps: unknown[]) {
  const last = useRef(performance.now());
  const cb = useRef(onTick);
  cb.current = onTick;
  useEffect(() => {
    last.current = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = now - last.current;
      last.current = now;
      if (document.visibilityState !== 'visible' || dt > 5000) return;
      cb.current(dt);
    };
    const id = setInterval(tick, 1000);
    const onVis = () => {
      last.current = performance.now();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
