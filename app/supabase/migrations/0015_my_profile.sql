-- 15단계: 프로필 대시보드
--  - my_residencies(): 내 평단가 목록에 movesLeft(오늘 층이 바뀌는 평단가 변경·층 이동 남은 횟수, 빌딩마다 하루 1회)를 더한다
--  - my_activity(): 내 활동 숫자 (입주 빌딩, 올린 소식, 받은 반응, 받은 댓글)
--  - list_my_posts(): 내가 쓴 소식 (모든 빌딩, 최신순 100개). 숨겨진 글도 보여 주어 직접 지울 수 있게 한다
-- 모두 본인 것만 돌려준다. 다른 사람의 평단가·활동은 어떤 함수로도 나가지 않는다.
-- 0001 ~ 0014 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

create or replace function public.my_residencies()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return coalesce((
    select json_agg(json_build_object(
      'buildingId', r.building_id,
      'avgPrice', r.avg_price,
      'floor', r.floor,
      'baseFloor', r.base_floor,
      'movesLeft', public.moves_left(r.last_moved_at),
      'updatedAt', r.updated_at
    ) order by r.updated_at desc)
    from residencies r
    where r.user_id = v_uid
  ), '[]'::json);
end;
$$;

create or replace function public.my_activity()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return json_build_object(
    'buildings', (select count(*) from residencies where user_id = v_uid),
    'posts', (select count(*) from news_posts where author_id = v_uid),
    'reactions', (select count(*) from reactions x join news_posts p on p.id = x.post_id where p.author_id = v_uid and x.user_id <> v_uid),
    'comments', (select count(*) from comments c join news_posts p on p.id = c.post_id where p.author_id = v_uid and c.author_id <> v_uid and c.status = 'visible')
  );
end;
$$;

create or replace function public.list_my_posts()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return coalesce((
    select json_agg(x order by x.created_at desc) from (
      select p.id, p.building_id as "buildingId", p.floor, p.body, p.source_url, p.created_at, p.edited_at, p.status,
        (select count(*) from reactions where post_id = p.id) as reactions,
        (select count(*) from comments c where c.post_id = p.id and c.status = 'visible') as comments
      from news_posts p
      where p.author_id = v_uid
      order by p.created_at desc
      limit 100
    ) x
  ), '[]'::json);
end;
$$;

revoke all on function public.my_activity() from public, anon;
revoke all on function public.list_my_posts() from public, anon;
grant execute on function public.my_activity() to authenticated;
grant execute on function public.list_my_posts() to authenticated;
