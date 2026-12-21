-- 13단계: 마을 빌딩 검색·목록에 띄우는 빌딩별 입주민 수.
-- 로그인 전에도 읽을 수 있도록 anon 에게 열지만, 내보내는 건 숫자뿐이다
-- (빌딩별 입주민 수, 가장 붐비는 층). 누가·평단가는 나가지 않는다.
-- 0012 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

create or replace function public.building_stats()
returns json language sql stable security definer set search_path = public as $$
  with f as (
    select building_id, floor, count(*)::int as n from residencies group by building_id, floor
  ), b as (
    select building_id, sum(n)::int as n,
      (array_agg(floor order by n desc, floor desc))[1] as top_floor
    from f group by building_id
  )
  select coalesce(json_agg(json_build_object('buildingId', building_id, 'residents', n, 'topFloor', top_floor)
    order by n desc, building_id), '[]'::json)
  from b
$$;

revoke all on function public.building_stats() from public;
grant execute on function public.building_stats() to anon, authenticated;
