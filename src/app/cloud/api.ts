/** Supabase 호출 모음. supabase-js 는 계정 기능이 켜졌을 때만 불러온다 (번들 분리). */
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { SaveData } from '../store/progress';
import { cloudConfig, supabaseProviderId, type LoginProvider } from './config';

let clientP: Promise<SupabaseClient> | null = null;

export function client(): Promise<SupabaseClient> {
  clientP ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(cloudConfig.url, cloudConfig.key, {
      // PKCE: 로그인 후 ?code= 로 돌아온다. 해시(#/...)는 화면 이동에 쓰므로 토큰을 해시로 받지 않는다.
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
    }),
  );
  return clientP;
}

export interface CloudUser {
  id: string;
  name: string;
  email: string | null;
  provider: string;
}

export function toUser(s: Session | null): CloudUser | null {
  const u = s?.user;
  if (!u) return null;
  const m = (u.user_metadata ?? {}) as Record<string, unknown>;
  const pick = (...ks: string[]) => ks.map((k) => m[k]).find((v) => typeof v === 'string' && v) as string | undefined;
  const provider = String(u.app_metadata?.provider ?? '').replace(/^custom:/, '');
  return {
    id: u.id,
    name: pick('name', 'full_name', 'nickname', 'preferred_username', 'user_name') ?? u.email ?? '이름 없음',
    email: u.email ?? null,
    provider,
  };
}

const RETURN_KEY = 'brain-dojo:return-hash';

export async function signIn(p: LoginProvider) {
  const sb = await client();
  try {
    sessionStorage.setItem(RETURN_KEY, location.hash || '#/');
  } catch {
    /* 저장 못 해도 시작 화면으로 돌아올 뿐 */
  }
  const { error } = await sb.auth.signInWithOAuth({
    provider: supabaseProviderId(p) as never,
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

/** 로그인에서 돌아온 직후: 주소의 ?code= 를 지우고 원래 보던 화면으로 */
export function restoreAfterLogin() {
  const url = new URL(location.href);
  if (!url.searchParams.has('code') && !url.searchParams.has('error')) return;
  let hash = '#/account';
  try {
    hash = sessionStorage.getItem(RETURN_KEY) || hash;
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    /* 무시 */
  }
  history.replaceState(null, '', url.pathname + hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export async function signOut() {
  const sb = await client();
  await sb.auth.signOut();
}

/** 계정에 저장된 기록 (없으면 null) */
export async function pull(userId: string): Promise<SaveData | null> {
  const sb = await client();
  const { data, error } = await sb.from('saves').select('data').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return (data?.data as SaveData | undefined) ?? null;
}

export async function push(userId: string, save: SaveData) {
  const sb = await client();
  const { error } = await sb.from('saves').upsert({ user_id: userId, data: save, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function removeCloud(userId: string) {
  const sb = await client();
  const { error } = await sb.from('saves').delete().eq('user_id', userId);
  if (error) throw error;
}
