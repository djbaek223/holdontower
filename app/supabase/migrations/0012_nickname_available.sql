-- 12단계: 별명 추천이 이미 쓰는 별명과 겹치지 않도록, 별명을 쓸 수 있는지 미리 확인한다.
-- 첫 화면(로그인 전)에서 쓰므로 anon 에게 열지만, 돌려주는 건 참/거짓뿐이다.
-- (들어갈 때 claim_nickname 이 다시 한 번 막는다.) 0011 다음에 실행. 여러 번 실행해도 안전하다.

create or replace function public.nickname_available(p_nickname text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_nickname ~ '^[가-힣a-zA-Z0-9_]{2,12}$'
     and not exists (
       select 1 from profiles
       where lower(nickname) = lower(p_nickname) and id is distinct from auth.uid()
     )
$$;

revoke all on function public.nickname_available(text) from public;
grant execute on function public.nickname_available(text) to anon, authenticated;
