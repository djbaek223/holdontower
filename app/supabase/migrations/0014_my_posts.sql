-- 14단계: 내 소식 수정·삭제
-- 쓴 사람만 자기 글을 고치거나 지울 수 있다. 고친 글은 edited_at 이 남아 "수정됨"으로 보인다.
-- 지우면 반응·댓글도 함께 지워진다 (외래 키 on delete cascade).
-- 0001 ~ 0013 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

alter table public.news_posts add column if not exists edited_at timestamptz;

-- 내 글 고치기: 보이는 글만, 새로 쓸 때와 같은 검사(이용 제한·금칙어·길이·링크)를 거친다.
create or replace function public.edit_my_post(p_post bigint, p_body text, p_source_url text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_body text;
  v_url text := nullif(btrim(coalesce(p_source_url, '')), '');
  v_author uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public.assert_not_restricted();
  select author_id into v_author from news_posts where id = p_post and status = 'visible';
  if not found then raise exception 'post_not_found'; end if;
  if v_author <> v_uid then raise exception 'not_author'; end if;
  v_body := public.check_text(p_body, 300, true);
  if v_url is not null and (v_url !~ '^https?://[^\s]+\.[^\s]+$' or char_length(v_url) > 300) then raise exception 'invalid_url'; end if;
  update news_posts set body = v_body, source_url = v_url, edited_at = now() where id = p_post;
  return json_build_object('id', p_post);
end;
$$;

-- 내 글 지우기: 숨겨진 글이라도 쓴 사람은 지울 수 있다.
create or replace function public.delete_my_post(p_post bigint)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_author uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select author_id into v_author from news_posts where id = p_post;
  if not found then raise exception 'post_not_found'; end if;
  if v_author <> v_uid then raise exception 'not_author'; end if;
  delete from news_posts where id = p_post;
  return json_build_object('id', p_post);
end;
$$;

-- 목록에 edited_at 을 더한다 (나머지는 0006 과 같다)
create or replace function public.list_floor_news(p_building text)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if public.my_floor(p_building) is null then raise exception 'not_resident'; end if;
  return coalesce((
    select json_agg(x order by x.created_at desc) from (
      select p.id, p.body, p.source_url, p.created_at, p.edited_at, p.floor, pr.nickname as author, p.author_id as author_id, p.author_id = v_uid as mine,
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

revoke all on function public.edit_my_post(bigint, text, text) from public, anon;
revoke all on function public.delete_my_post(bigint) from public, anon;
grant execute on function public.edit_my_post(bigint, text, text) to authenticated;
grant execute on function public.delete_my_post(bigint) to authenticated;
