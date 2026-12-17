/**
 * localStorage 안전 래퍼. 모든 접근을 try/catch 로 감싸고,
 * 저장이 안 되는 환경(사생활 보호 모드, 용량 초과 등)에서는 메모리에 보관해 게임을 계속한다.
 */
const memory = new Map<string, string>();
let healthy = true;
const listeners = new Set<(ok: boolean) => void>();

function setHealthy(ok: boolean) {
  if (healthy !== ok) {
    healthy = ok;
    listeners.forEach((l) => l(ok));
  }
}

function ls(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readItem(key: string): string | null {
  try {
    const s = ls();
    if (!s) {
      setHealthy(false);
      return memory.get(key) ?? null;
    }
    return s.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    setHealthy(false);
    return memory.get(key) ?? null;
  }
}

export function writeItem(key: string, value: string): boolean {
  memory.set(key, value);
  try {
    const s = ls();
    if (!s) {
      setHealthy(false);
      return false;
    }
    s.setItem(key, value);
    setHealthy(true);
    return true;
  } catch {
    setHealthy(false);
    return false;
  }
}

export const storageHealthy = () => healthy;

export function onStorageHealth(fn: (ok: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 테스트용 */
export function _resetMemory() {
  memory.clear();
  healthy = true;
}
