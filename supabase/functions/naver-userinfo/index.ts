// 네이버 사용자 정보 중계 (Supabase Edge Function)
//
// 네이버의 사용자 정보 응답은 { resultcode, message, response: { id, email, name, ... } } 처럼 한 단계 안에 들어 있어서,
// Supabase 의 사용자 지정 OAuth 제공자가 id·email 을 바로 읽지 못할 수 있다.
// 이 함수는 Supabase 가 보내는 네이버 액세스 토큰을 그대로 네이버에 전달하고, 결과를 평평하게 펴서 돌려준다.
// 비밀 값은 다루지 않는다 (토큰은 저장하지 않고 네이버로만 보냄).
//
// 배포: Supabase 대시보드 → Edge Functions → 새 함수 "naver-userinfo" 에 이 파일 내용을 붙여 넣고,
//       "Verify JWT"(JWT 확인)를 끈다 — 호출하는 쪽이 Supabase 로그인 서버이고, 넘어오는 토큰은 네이버 토큰이기 때문.
// 주소: https://<프로젝트>.supabase.co/functions/v1/naver-userinfo  → 네이버 제공자 설정의 UserInfo URL 에 넣는다.

Deno.serve(async (req: Request) => {
  const auth = req.headers.get('authorization') ?? '';
  if (!/^bearer\s+\S+/i.test(auth)) {
    return Response.json({ error: 'missing bearer token' }, { status: 401 });
  }
  const r = await fetch('https://openapi.naver.com/v1/nid/me', { headers: { authorization: auth } });
  const body = await r.json().catch(() => null);
  const u = body?.response;
  if (!r.ok || body?.resultcode !== '00' || !u?.id) {
    return Response.json({ error: 'naver userinfo failed', detail: body?.message ?? r.status }, { status: 401 });
  }
  return Response.json({
    sub: String(u.id),
    id: String(u.id),
    email: u.email ?? null,
    email_verified: Boolean(u.email),
    name: u.name ?? u.nickname ?? null,
    nickname: u.nickname ?? null,
    picture: u.profile_image ?? null,
  });
});
