/**
 * 저장 데이터 컨텍스트. 바뀔 때마다 0.4초 디바운스로 저장하고,
 * 화면이 숨겨질 때(visibilitychange·pagehide — iPhone 사파리 대응)는 즉시 저장한다.
 * 같은 사이트를 여러 탭에서 열면, 다른 탭이 저장한 내용을 바로 받아 와서
 * 오래된 탭이 새 기록을 덮어쓰지 않게 한다 (storage 이벤트).
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { loadSave, persist, STORAGE_KEY, type SaveData } from './store/progress';
import { onStorageHealth, storageHealthy } from './store/storage';

interface Ctx {
  data: SaveData;
  update: (fn: (d: SaveData) => SaveData) => void;
  flush: () => void;
  /** 렌더와 상관없이 지금 이 순간의 최신 저장본 (비동기 동기화용) */
  get: () => SaveData;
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
      if (next === d) return d;
      dirty.current = true;
      return { ...next, savedAt: Date.now() };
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
    // 다른 탭이 저장함 → 그 내용을 이 탭의 상태로 받아 온다 (오래된 탭이 새 기록을 덮어쓰지 않게).
    // 단, 이 탭에 아직 저장 전인 변경(방금 둔 수)이 있으면 버리지 않고 바로 저장한다.
    const onOtherTab = (e: StorageEvent) => {
      if (e.key !== null && e.key !== STORAGE_KEY) return;
      if (dirty.current) {
        flush();
        return;
      }
      const next = loadSave();
      latest.current = next;
      setData(next);
    };
    window.addEventListener('storage', onOtherTab);
    const off = onStorageHealth(setStorageOk);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('storage', onOtherTab);
      off();
    };
  }, [flush]);

  useEffect(() => {
    document.documentElement.dataset.theme = data.settings.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', data.settings.theme === 'dark' ? '#111214' : '#fbfbfa');
  }, [data.settings.theme]);

  const get = useCallback(() => latest.current, []);
  return <SaveCtx.Provider value={{ data, update, flush, get, storageOk }}>{children}</SaveCtx.Provider>;
}

export function useSave(): Ctx {
  const c = useContext(SaveCtx);
  if (!c) throw new Error('SaveProvider 가 필요합니다');
  return c;
}
