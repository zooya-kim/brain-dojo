/**
 * 계정 로그인과 기록 동기화.
 * - 로그인하면: 계정의 기록과 이 기기의 기록을 합쳐(mergeSaves) 양쪽에 반영 → 어느 기기에서 푼 것도 사라지지 않음
 * - 로그인한 동안: 기록이 바뀌면 몇 초 뒤, 화면을 떠날 때 계정에 올리고, 화면으로 돌아올 때 다른 기기의 변경을 받아 옴
 * - 올리기 전에 늘 한 번 받아서 합친 뒤 올린다 (두 기기가 번갈아 써도 한쪽 기록이 지워지지 않게)
 * 설정(cloud.config.json)이 비어 있으면 아무것도 하지 않는다.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { mergeSaves, sameContent } from '../store/merge';
import { useSave } from '../SaveContext';
import { client, type CloudUser, pull, push, removeCloud, restoreAfterLogin, signIn, signOut, toUser } from './api';
import { cloudEnabled, type LoginProvider } from './config';

type Status = 'off' | 'loading' | 'signed-out' | 'syncing' | 'synced' | 'error';

interface Ctx {
  enabled: boolean;
  status: Status;
  user: CloudUser | null;
  lastSync: number | null;
  error: string | null;
  login: (p: LoginProvider) => Promise<void>;
  logout: () => Promise<void>;
  syncNow: () => Promise<void>;
  deleteCloud: () => Promise<void>;
}

const CloudCtx = createContext<Ctx | null>(null);
const PUSH_DELAY = 15000;

const messageOf = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/fetch|network/i.test(m)) return '인터넷 연결을 확인해 주세요. 이 기기에는 계속 저장돼요.';
  return m;
};

export function CloudProvider({ children }: { children: ReactNode }) {
  const { data, update, get } = useSave();
  const [user, setUser] = useState<CloudUser | null>(null);
  const [status, setStatus] = useState<Status>(cloudEnabled ? 'loading' : 'off');
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const userRef = useRef<CloudUser | null>(null);
  userRef.current = user;
  const busy = useRef<Promise<void> | null>(null);
  const pushedAt = useRef(0);

  /** 받기 → 합치기 → 이 기기에 반영 → 올리기 */
  const sync = useCallback(async () => {
    const u = userRef.current;
    if (!u) return;
    if (busy.current) return busy.current;
    const run = (async () => {
      setStatus('syncing');
      try {
        const remote = await pull(u.id);
        if (remote) update((d) => {
          const m = mergeSaves(d, remote);
          return sameContent(m, d) ? d : m;
        });
        // update 는 다음 렌더에 반영되므로, 올릴 내용은 지금 값으로 다시 합쳐서 만든다
        const merged = remote ? mergeSaves(get(), remote) : get();
        if (!remote || !sameContent(merged, remote)) await push(u.id, merged);
        pushedAt.current = merged.savedAt ?? Date.now();
        setLastSync(Date.now());
        setError(null);
        setStatus('synced');
      } catch (e) {
        setError(messageOf(e));
        setStatus('error');
      }
    })();
    busy.current = run;
    try {
      await run;
    } finally {
      busy.current = null;
    }
  }, [get, update]);

  // 세션 시작·변경
  useEffect(() => {
    if (!cloudEnabled) return;
    let alive = true;
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        const sb = await client();
        const { data: s, error: se } = await sb.auth.getSession().finally(restoreAfterLogin);
        if (!alive) return;
        if (se) setError(`로그인을 마치지 못했어요: ${messageOf(se)}`);
        const u = toUser(s.session);
        setUser(u);
        setStatus(u ? 'syncing' : 'signed-out');
        const { data: sub } = sb.auth.onAuthStateChange((_ev, session) => {
          const nu = toUser(session);
          setUser((prev) => (prev?.id === nu?.id ? prev : nu));
          if (!nu) setStatus('signed-out');
        });
        unsub = () => sub.subscription.unsubscribe();
      } catch (e) {
        restoreAfterLogin();
        if (alive) {
          setError(messageOf(e));
          setStatus('error');
        }
      }
    })();
    return () => {
      alive = false;
      unsub?.();
    };
  }, []);

  // 로그인되면 바로 한 번 합치기
  useEffect(() => {
    if (user) void sync();
  }, [user, sync]);

  // 기록이 바뀌면 조금 있다가 올리기. 타이머가 1초마다 기록을 바꾸므로 '미루기'가 아니라
  // '첫 변경 후 PUSH_DELAY 뒤에 한 번' (풀이 중에도 15초마다 올라간다)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!user || (data.savedAt ?? 0) <= pushedAt.current || pending.current) return;
    pending.current = setTimeout(() => {
      pending.current = null;
      void sync();
    }, PUSH_DELAY);
  }, [data.savedAt, user, sync]);
  useEffect(() => () => {
    if (pending.current) clearTimeout(pending.current);
  }, []);

  // 화면을 떠날 때 올리고, 돌아올 때 다른 기기 변경 받기
  useEffect(() => {
    if (!user) return;
    const onVis = () => void sync();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [user, sync]);

  const login = useCallback(async (p: LoginProvider) => {
    setError(null);
    try {
      await signIn(p); // 로그인 화면으로 이동한다
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  const logout = useCallback(async () => {
    await sync(); // 마지막 변경을 올리고 나간다
    await signOut();
    setUser(null);
    setLastSync(null);
    setStatus('signed-out');
  }, [sync]);

  const deleteCloud = useCallback(async () => {
    const u = userRef.current;
    if (!u) return;
    await removeCloud(u.id);
    await signOut();
    setUser(null);
    setLastSync(null);
    setStatus('signed-out');
  }, []);

  return (
    <CloudCtx.Provider value={{ enabled: cloudEnabled, status, user, lastSync, error, login, logout, syncNow: sync, deleteCloud }}>
      {children}
    </CloudCtx.Provider>
  );
}

export function useCloud(): Ctx {
  const c = useContext(CloudCtx);
  if (!c) throw new Error('CloudProvider 가 필요합니다');
  return c;
}
