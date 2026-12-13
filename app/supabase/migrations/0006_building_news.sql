-- 6단계: 층 소식 → 빌딩 전체 소식
-- 라운지 게시판을 그 빌딩의 모든 층 입주민이 함께 읽고 쓰는 게시판으로 바꾼다.
-- 글은 여전히 쓴 사람의 층(news_posts.floor)을 기록하고, 목록에 floor 를 내보내 "20층에서 올린 글" 표시에 쓴다.
-- 반응·댓글도 같은 빌딩 입주민이면 어느 층에서든 할 수 있다.
-- 0001 ~ 0005 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

-- 소식 하나가 내가 입주한 빌딩의 소식인지 (아니면 오류). 이름은 기존 호출부 때문에 그대로 둔다.
create or replace function public.assert_post_on_my_floor(p_post bigint)
returns public.news_posts language plpgsql stable security definer set search_path = public as $$
declare
  p news_posts;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into p from news_posts where id = p_post and status = 'visible';
  if not found then raise exception 'post_not_found'; end if;
  if public.my_floor(p.building_id) is null then raise exception 'not_resident'; end if;
  return p;
end;
$$;

-- 빌딩 전체 소식 최신순 50개 (쓴 층, 반응 수, 내 반응, 댓글 수 포함). 차단한 사람 글·댓글은 뺀다.
create or replace function public.list_floor_news(p_building text)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if public.my_floor(p_building) is null then raise exception 'not_resident'; end if;
  return coalesce((
    select json_agg(x order by x.created_at desc) from (
      select p.id, p.body, p.source_url, p.created_at, p.floor, pr.nickname as author, p.author_id as author_id, p.author_id = v_uid as mine,
        coalesce((select json_object_agg(t.type, t.n) from (select type, count(*) as n from reactions where post_id = p.id group by type) t), '{}'::json) as reactions,
        coalesce((select json_agg(type) from reactions where post_id = p.id and user_id = v_uid), '[]'::json) as my_reactions,
        (select count(*) from comments c where c.post_id = p.id and c.status = 'visible'
           and not exists (select 1 from blocks bl where bl.blocker = v_uid and bl.blocked = c.author_id)) as comments
      from news_posts p join profiles pr on pr.id = p.author_id
      where p.building_id = p_building and p.status = 'visible'
        and not exists (select 1 from blocks bl where bl.blocker = v_uid and bl.blocked = p.author_id)
      order by p.created_at desc
      limit 50
    ) x
  ), '[]'::json);
end;
$$;

create index if not exists news_posts_building_idx on public.news_posts (building_id, created_at desc);
