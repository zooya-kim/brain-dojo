/**
 * 저장 데이터 컨텍스트. 바뀔 때마다 0.4초 디바운스로 저장하고,
 * 화면이 숨겨질 때(visibilitychange·pagehide — iPhone 사파리 대응)는 즉시 저장한다.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { loadSave, persist, type SaveData } from './store/progress';
import { onStorageHealth, storageHealthy } from './store/storage';

interface Ctx {
  data: SaveData;
  update: (fn: (d: SaveData) => SaveData) => void;
  flush: () => void;
  storageOk: boolean;
}

const SaveCtx = createContext<Ctx | null>(null);

export function SaveProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<SaveData>(() => loadSave());
  const [storageOk, setStorageOk] = useState(storageHealthy());
  const latest = useRef(data);
  const dirty = useRef(false);
  latest.current = data;

  const flush = useCallback(() => {
    if (!dirty.current) return;
    dirty.current = false;
    persist(latest.current);
  }, []);

  const update = useCallback((fn: (d: SaveData) => SaveData) => {
    setData((d) => {
      const next = fn(d);
      if (next !== d) dirty.current = true;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(flush, 400);
    return () => clearTimeout(t);
  }, [data, flush]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    const off = onStorageHealth(setStorageOk);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      off();
    };
  }, [flush]);

  useEffect(() => {
    document.documentElement.dataset.theme = data.settings.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', data.settings.theme === 'dark' ? '#111214' : '#fbfbfa');
  }, [data.settings.theme]);

  return <SaveCtx.Provider value={{ data, update, flush, storageOk }}>{children}</SaveCtx.Provider>;
}

export function useSave(): Ctx {
  const c = useContext(SaveCtx);
  if (!c) throw new Error('SaveProvider 가 필요합니다');
  return c;
}
