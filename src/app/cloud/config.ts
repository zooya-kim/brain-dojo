/**
 * 계정 저장(Supabase) 설정. 값이 비어 있으면 로그인 기능 전체가 꺼지고, 지금처럼 이 기기에만 저장한다.
 * supabaseKey 는 공개용 키(publishable/anon)라 저장소에 올려도 된다 — 데이터는 행 단위 보안(RLS)으로
 * "자기 기록만 읽고 쓰기"가 강제된다 (supabase/schema.sql). 비밀 키(service_role, 각 로그인의 client secret)는
 * 절대 여기 넣지 말고 Supabase 대시보드에만 넣는다.
 */
import raw from '../../config/cloud.config.json';

export type LoginProvider = 'google' | 'kakao' | 'naver';

const env = import.meta.env as Record<string, string | undefined>;
export const cloudConfig = {
  url: env.VITE_SUPABASE_URL || raw.supabaseUrl,
  key: env.VITE_SUPABASE_KEY || raw.supabaseKey,
  providers: (raw.providers as LoginProvider[]).filter((p) => ['google', 'kakao', 'naver'].includes(p)),
};

/** 연결 정보와, 설정을 마친 로그인이 하나 이상 있어야 켜진다 (준비 안 된 로그인 버튼을 보이지 않게) */
export const cloudEnabled = Boolean(cloudConfig.url && cloudConfig.key && cloudConfig.providers.length);

/** Supabase 에 등록할 때의 이름. 네이버는 기본 제공이 아니라 사용자 지정 OAuth 제공자로 등록한다. */
export const supabaseProviderId = (p: LoginProvider) => (p === 'naver' ? 'custom:naver' : p);

export const PROVIDER_KO: Record<LoginProvider, string> = { google: 'Google', kakao: '카카오', naver: '네이버' };
