# 계정 저장(간편 로그인) 설정 안내

사이트는 지금처럼 **GitHub Pages**에 그대로 두고, 로그인과 기록 보관만 **Supabase**(무료 플랜)가 맡습니다.
코드는 이미 들어 있고, 아래 설정을 마친 뒤 `src/config/cloud.config.json` 에 두 값을 넣으면 화면에 로그인이 나타납니다.
설정 전에는 로그인 메뉴가 보이지 않고 지금처럼 브라우저에만 저장됩니다.

| 로그인 | Supabase 지원 | 비고 |
|---|---|---|
| Google | 기본 제공 | |
| 카카오 | 기본 제공 | 이메일 받기는 비즈 앱만 가능 → 이메일 없이 가입 허용으로 설정 |
| 네이버 | 사용자 지정 OAuth 제공자 (무료 플랜 3개까지) | 사용자 정보 중계 함수(`supabase/functions/naver-userinfo`)를 함께 씀 |

> **비밀 값 주의** — 각 서비스의 *Client Secret* 과 Supabase 의 *service_role / secret 키* 는 **Supabase 대시보드에만** 넣고,
> 저장소·채팅·`cloud.config.json` 에는 절대 넣지 마세요. `cloud.config.json` 에는 **프로젝트 URL** 과 **공개 키(publishable / anon)** 만 들어갑니다.
> 공개 키는 원래 브라우저에 노출되는 값이고, 기록은 행 단위 보안(RLS)으로 "자기 기록만" 읽고 쓸 수 있습니다.

아래에서 `<ref>` 는 Supabase 프로젝트 주소 `https://<ref>.supabase.co` 의 앞부분입니다.
사이트 주소는 `https://zooya-kim.github.io/brain-dojo/` 입니다.

---

## 1. Supabase 프로젝트 만들기

1. https://supabase.com 에 가입하고 **New project** (무료 플랜, 지역은 Northeast Asia (Seoul) 권장).
2. **SQL Editor** → 이 저장소의 `supabase/schema.sql` 내용을 붙여 넣고 **Run**. (`saves` 테이블 + 자기 기록만 접근하는 규칙)
3. **Authentication → URL Configuration**
   - Site URL: `https://zooya-kim.github.io/brain-dojo/`
   - Redirect URLs 에 추가: `https://zooya-kim.github.io/brain-dojo/` 그리고 (로컬 개발용) `http://localhost:5173/`
4. **Project Settings → API (또는 API Keys)** 에서
   - Project URL (`https://<ref>.supabase.co`)
   - Publishable key (예전 이름 anon public key)
   두 값을 적어 둡니다 → 6단계에서 사용.

로그인 콜백 주소(각 서비스에 등록할 주소)는 모두 `https://<ref>.supabase.co/auth/v1/callback` 입니다.
(네이버처럼 사용자 지정 제공자는 만들 때 화면에 표시되는 Callback URL 을 그대로 쓰세요.)

## 2. Google

1. https://console.cloud.google.com → 프로젝트 만들기 → **APIs & Services → OAuth consent screen**(Google Auth Platform) 설정
   - 앱 이름 "두뇌 연습실", 지원 이메일, 범위는 기본(email, profile, openid)
   - 게시 상태를 **In production** 으로 해야 아무 Google 계정이나 로그인 가능 (Testing 이면 등록한 테스트 사용자만)
2. **Credentials → Create credentials → OAuth client ID** → 유형 *Web application*
   - Authorized JavaScript origins: `https://zooya-kim.github.io`
   - Authorized redirect URIs: `https://<ref>.supabase.co/auth/v1/callback`
3. 받은 Client ID / Client Secret → Supabase **Authentication → Sign In / Providers → Google** 에 입력하고 Enable.

## 3. 카카오

1. https://developers.kakao.com → 내 애플리케이션 → 애플리케이션 추가
2. **앱 키**의 *REST API 키* = Client ID
3. **카카오 로그인** 활성화(ON), **Redirect URI** 에 `https://<ref>.supabase.co/auth/v1/callback`
4. **보안 → Client Secret** 코드 생성, 활성화 상태 *사용함*
5. **동의 항목**: 닉네임(profile_nickname), 프로필 사진(profile_image) 설정
   - 이메일(account_email)은 비즈 앱 전환(사업자 정보 등록)이 필요 → 이 게임은 이메일이 필요 없으므로 생략 가능
6. **플랫폼 → Web** 사이트 도메인에 `https://zooya-kim.github.io`
7. Supabase **Providers → Kakao**: Client ID(REST API 키), Client Secret 입력, **Allow users without an email**(이메일 없는 사용자 허용) 켜기, Enable.

## 4. 네이버

1. https://developers.naver.com → Application → 애플리케이션 등록
   - 사용 API: **네이버 로그인**, 제공 정보: 이름 또는 별명, (선택) 이메일
   - 서비스 환경 **PC 웹**: 서비스 URL `https://zooya-kim.github.io`, Callback URL 은 5번에서 Supabase 가 보여 주는 주소
2. Client ID / Client Secret 확인
3. Supabase **Edge Functions → Deploy a new function → Via Editor**
   - 이름 `naver-userinfo`, 내용은 이 저장소의 `supabase/functions/naver-userinfo/index.ts`
   - 함수 설정에서 **Verify JWT(Enforce JWT verification) 끄기** — 호출하는 쪽이 Supabase 로그인 서버이고, 넘어오는 토큰은 네이버 토큰이라서
4. Supabase **Authentication → Providers → New Provider → Manual configuration (OAuth2)**
   - Identifier: `custom:naver`  ← 코드가 이 이름을 씁니다
   - Name: 네이버
   - Client ID / Client Secret: 네이버에서 받은 값
   - Issuer URL: `https://nid.naver.com` (필수 칸이라 넣어 둠)
   - Authorization URL: `https://nid.naver.com/oauth2.0/authorize`
   - Token URL: `https://nid.naver.com/oauth2.0/token`
   - UserInfo URL: `https://<ref>.supabase.co/functions/v1/naver-userinfo`
   - Scopes: 비워 두거나 네이버가 요구하지 않으면 생략
   - PKCE: 네이버가 PKCE 를 지원하지 않으면 **끄기**
   - 이메일 동의를 안 받는다면 **email optional** 켜기
5. 표시되는 **Callback URL** 을 네이버 애플리케이션의 Callback URL 에 등록.

> 네이버 연동은 Supabase 문서에 예시가 없는 조합이라, 실제 로그인으로 한 번 확인해야 합니다.
> 로그인 후 "로그인을 마치지 못했어요"가 뜨면 Supabase **Authentication → Logs** 의 오류 문구를 알려 주세요.

## 5. 로그인 버튼 켜기

`src/config/cloud.config.json` 의 `providers` 에 설정을 마친 로그인만 넣습니다. 비어 있으면 로그인 기능 전체가 숨겨집니다. 예: `["google", "kakao"]`

## 6. 사이트에 연결

`src/config/cloud.config.json`:

```json
{
  "supabaseUrl": "https://<ref>.supabase.co",
  "supabaseKey": "sb_publishable_...",
  "providers": ["google", "kakao", "naver"]
}
```

커밋·푸시하면 GitHub Pages 에 자동 배포되고, 상단에 "로그인"이 나타납니다.

## 동작 방식

- 로그인하면 **이 기기의 기록 + 계정의 기록을 합쳐서** 양쪽에 저장합니다. (라운드 결과·연습 기록은 합집합, 잠금 해제·최고 기록은 더 좋은 쪽, 진행 중인 라운드는 최근 것)
- 로그인한 동안 기록이 바뀌면 15초 안에, 그리고 화면을 떠날 때 계정에 올라갑니다. 다른 기기에서 돌아오면 그 사이 변경을 받아 합칩니다.
- 인터넷이 끊겨도 이 기기에는 계속 저장되고, 다시 연결되면 합쳐집니다.
- 로그아웃해도 이 기기의 기록은 남습니다. 계정 화면의 "계정에 저장된 기록 삭제"로 계정 쪽 기록을 지울 수 있습니다.
- 무료 플랜 Supabase 프로젝트는 일주일간 요청이 없으면 일시 정지될 수 있습니다(대시보드에서 다시 켜면 데이터는 그대로).
