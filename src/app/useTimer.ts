/**
 * 풀이 타이머: 1초마다 지난 시간을 넘겨준다. 화면이 보이고 창에 포커스가 있을 때만 흐르고
 * (다른 창을 보는 동안은 멈춤 — 두 창을 나란히 띄워도 뒤쪽 창이 기록을 덮어쓰지 않게),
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
      if (document.visibilityState !== 'visible' || !document.hasFocus() || dt > 5000) return;
      cb.current(dt);
    };
    const id = setInterval(tick, 1000);
    const onVis = () => {
      last.current = performance.now();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
