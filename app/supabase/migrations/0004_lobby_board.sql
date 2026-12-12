-- 5단계: 로비 현황판 (빈 층 대책)
-- 1층 로비 벽의 현황판에 빌딩의 층별 입주민 수와 최근 24시간 소식 수를 보여 준다.
-- 개인 정보(누가, 평단가)는 내보내지 않고 층별 숫자만 준다. 로그인한 사람만 읽는다.
-- 0001 ~ 0003 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

create or replace function public.lobby_board(p_building text)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return (
    with f as (
      select floor, count(*)::int as residents from residencies where building_id = p_building group by floor
    ), n as (
      select floor, count(*)::int as news from news_posts
      where building_id = p_building and status = 'visible' and created_at > now() - interval '24 hours'
      group by floor
    ), j as (
      select coalesce(f.floor, n.floor) as floor, coalesce(f.residents, 0) as residents, coalesce(n.news, 0) as news
      from f full join n on n.floor = f.floor
    )
    select json_build_object(
      'total', coalesce((select sum(residents) from j), 0),
      'floors', coalesce((
        select json_agg(json_build_object('floor', floor, 'residents', residents, 'news', news) order by residents desc, news desc, floor)
        from j
      ), '[]'::json)
    )
  );
end;
$$;

revoke all on function public.lobby_board(text) from public, anon;
grant execute on function public.lobby_board(text) to authenticated;
