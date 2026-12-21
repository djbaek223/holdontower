-- 11단계: 첫 화면(별명 넣기) 위에 띄우는 마을 현황 한 줄.
-- 로그인 전에도 읽을 수 있도록 anon 에게 열지만, 내보내는 건 숫자뿐이다
-- (전체 입주민 수, 가장 붐비는 층과 빌딩의 인원). 누가·평단가는 나가지 않는다.
-- 0010 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

create or replace function public.town_highlights()
returns json language sql stable security definer set search_path = public as $$
  with f as (
    select building_id, floor, count(*)::int as n from residencies group by building_id, floor
  ), b as (
    select building_id, count(*)::int as n from residencies group by building_id
  )
  select json_build_object(
    'total', coalesce((select sum(n) from b), 0),
    'topFloor', (
      select json_build_object('buildingId', building_id, 'floor', floor, 'residents', n)
      from f order by n desc, floor desc, building_id limit 1
    ),
    'topBuilding', (
      select json_build_object('buildingId', building_id, 'residents', n)
      from b order by n desc, building_id limit 1
    )
  )
$$;

revoke all on function public.town_highlights() from public;
grant execute on function public.town_highlights() to anon, authenticated;
