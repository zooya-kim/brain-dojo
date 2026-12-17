-- 두뇌 연습실: 계정별 기록 저장 테이블
-- Supabase 대시보드 → SQL Editor 에 붙여 넣고 Run.
-- 한 계정당 한 줄(기록 전체를 JSON 으로), 행 단위 보안(RLS)으로 "자기 줄만" 읽고 쓸 수 있다.

create table if not exists public.saves (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.saves enable row level security;

drop policy if exists "read own save"   on public.saves;
drop policy if exists "insert own save" on public.saves;
drop policy if exists "update own save" on public.saves;
drop policy if exists "delete own save" on public.saves;

create policy "read own save"   on public.saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own save" on public.saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own save" on public.saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own save" on public.saves for delete to authenticated using ((select auth.uid()) = user_id);

-- 기록 하나가 지나치게 커지지 않게 (보통 수십~수백 KB)
alter table public.saves drop constraint if exists saves_size;
alter table public.saves add constraint saves_size check (pg_column_size(data) < 2000000);
