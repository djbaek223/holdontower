-- 10단계: 안내 데스크에서 평단가 삭제 (= 그 빌딩에서 퇴거).
-- 지운 뒤 바로 다시 입력해 '층 변경 하루 1번' 제한을 피하지 못하도록
-- 퇴거할 때의 층·마지막 이동 시각을 남겨 두고, 다시 입주할 때 평단가 변경과 같은 규칙을 적용한다.
-- 올린 소식·댓글은 그대로 남는다 (탈퇴하면 모두 지워진다). 다시 실행해도 안전하다.

create table if not exists public.residency_exits (
  user_id uuid not null references auth.users (id) on delete cascade,
  building_id text not null references public.buildings (id) on delete cascade,
  floor integer not null,
  last_moved_at timestamptz,
  left_at timestamptz not null default now(),
  primary key (user_id, building_id)
);
alter table public.residency_exits enable row level security; -- 정책 없음: 함수로만 다룬다

create or replace function public.leave_building(p_building text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  r residencies;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  delete from residencies where user_id = v_uid and building_id = p_building returning * into r;
  if not found then raise exception 'not_resident'; end if;
  insert into residency_exits (user_id, building_id, floor, last_moved_at, left_at)
  values (v_uid, p_building, r.floor, r.last_moved_at, now())
  on conflict (user_id, building_id) do update
    set floor = excluded.floor, last_moved_at = excluded.last_moved_at, left_at = excluded.left_at;
end;
$$;

-- 0007 의 입주 함수에 '퇴거 기록' 확인을 더한다
create or replace function public.enter_with_price(p_building text, p_price bigint)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  b buildings;
  r residencies;
  x residency_exits;
  v_floor integer;
  v_last timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000000000 then raise exception 'invalid_price'; end if;
  select * into b from buildings where id = p_building;
  if not found then raise exception 'unknown_building'; end if;

  v_floor := public.calc_floor(p_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step);
  select * into r from residencies where user_id = v_uid and building_id = p_building for update;

  if not found then
    -- 오늘 퇴거한 빌딩에 다시 입주: 퇴거 전 층과 다르면 평단가 변경처럼 하루 1번
    select * into x from residency_exits where user_id = v_uid and building_id = p_building for update;
    v_last := null;
    if found then
      if v_floor = x.floor then
        v_last := x.last_moved_at;
      else
        if public.moves_left(x.last_moved_at) < 1 then raise exception 'no_moves_left'; end if;
        v_last := now();
      end if;
      delete from residency_exits where user_id = v_uid and building_id = p_building;
    end if;
    insert into residencies (user_id, building_id, avg_price, base_floor, floor, last_moved_at)
    values (v_uid, p_building, p_price, v_floor, v_floor, v_last)
    returning * into r;
  elsif v_floor = r.floor then
    update residencies set avg_price = p_price, base_floor = v_floor, updated_at = now()
    where user_id = v_uid and building_id = p_building returning * into r;
  else
    if public.moves_left(r.last_moved_at) < 1 then raise exception 'no_moves_left'; end if;
    update residencies
    set avg_price = p_price, base_floor = v_floor, floor = v_floor, last_moved_at = now(), updated_at = now()
    where user_id = v_uid and building_id = p_building returning * into r;
  end if;
  return public.residency_json(r);
end;
$$;

revoke all on function public.leave_building(text) from public, anon;
grant execute on function public.leave_building(text) to authenticated;
revoke all on function public.enter_with_price(text, bigint) from public, anon;
grant execute on function public.enter_with_price(text, bigint) to authenticated;
