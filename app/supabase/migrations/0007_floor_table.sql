-- 7단계: 층 단가·구분표 적용 (app/src/config/buildings.ts 와 같은 값)
--  * 모든 종목 1층 = 1만 원. 하단 통합(~merged_floor_max) 위로는 floor_step 층씩 한 블록, 블록 맨 위 층으로 표시
--    예) 셀트리온: 통합 1~10F, 2층 단위 → ~10F, 12F, 14F … 34F (평단 11층·12층 → 12F)
--  * 최상위층(max_floor)은 현재 주가 +50%. 넘으면 옥상(max_floor + 1).
--  * 삼성생명 빌딩을 삼성물산으로 교체한다 (삼성생명 입주·소식은 지운다).
--  * 기존 입주민의 층은 새 규칙으로 다시 계산한다 (지금 머무는 층도 평단가 기준 층으로 되돌림).
-- 0001 ~ 0006 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

alter table public.buildings add column if not exists floor_step integer not null default 1;
do $$ begin
  alter table public.buildings add constraint buildings_floor_step_check check (floor_step >= 1);
exception when duplicate_object then null; end $$;

-- 평단가 → 층 (블록 단위). src/lib/floor.ts calcFloor 와 같은 계산
create or replace function public.calc_floor(p_price bigint, p_unit integer, p_merged integer, p_max integer, p_step integer)
returns integer language sql immutable as $$
  select case
    when greatest(1, p_price / p_unit) > p_max then p_max + 1
    when greatest(1, p_price / p_unit) <= p_merged then 1
    else least(p_max, p_merged + ceil(((p_price / p_unit) - p_merged)::numeric / greatest(1, p_step))::integer * greatest(1, p_step))
  end
$$;

-- 엘리베이터 버튼: 1(통합), merged+step … max (step 간격), 옥상
create or replace function public.floor_buttons(p_merged integer, p_max integer, p_step integer)
returns integer[] language sql immutable as $$
  select array[1] || array(select generate_series(p_merged + greatest(1, p_step), p_max, greatest(1, p_step))) || array[p_max + 1]
$$;

-- 빌딩 값 (현재 주가 기준 층 단가·구분표)
insert into public.buildings (id, name, floor_unit, merged_floor_max, max_floor, floor_step) values
  ('kbfinancial', 'KB금융', 10000, 5, 22, 1),
  ('samsung', '삼성전자', 10000, 10, 27, 1),
  ('celltrion', '셀트리온', 10000, 10, 34, 2),
  ('hyundai', '현대자동차', 10000, 14, 42, 2),
  ('samsungcnt', '삼성물산', 10000, 16, 46, 2),
  ('lges', 'LG에너지솔루션', 10000, 16, 50, 2),
  ('sksquare', 'SK스퀘어', 10000, 30, 105, 5),
  ('semco', '삼성전기', 10000, 45, 135, 5),
  ('skhynix', 'SK하이닉스', 10000, 60, 180, 10),
  ('samsungbio', '삼성바이오로직스', 10000, 70, 220, 10)
on conflict (id) do update set
  name = excluded.name,
  floor_unit = excluded.floor_unit,
  merged_floor_max = excluded.merged_floor_max,
  max_floor = excluded.max_floor,
  floor_step = excluded.floor_step;

-- 삼성생명 → 삼성물산 교체: 삼성생명 소식(댓글·반응은 함께 지워짐)·입주를 지우고 빌딩을 뺀다
delete from public.news_posts where building_id = 'samsunglife';
delete from public.residencies where building_id = 'samsunglife';
delete from public.buildings where id = 'samsunglife';

-- 기존 입주민 층을 새 규칙으로 다시 계산
update public.residencies r
set base_floor = public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step),
    floor = public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step),
    updated_at = now()
from public.buildings b
where b.id = r.building_id
  and (r.base_floor, r.floor) is distinct from (
    public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step),
    public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step));

-- 입주(평단가 입력): 블록 단위 층
create or replace function public.enter_with_price(p_building text, p_price bigint)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  b buildings;
  r residencies;
  v_floor integer;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000000000 then raise exception 'invalid_price'; end if;
  select * into b from buildings where id = p_building;
  if not found then raise exception 'unknown_building'; end if;

  v_floor := public.calc_floor(p_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step);
  select * into r from residencies where user_id = v_uid and building_id = p_building for update;

  if not found then
    insert into residencies (user_id, building_id, avg_price, base_floor, floor)
    values (v_uid, p_building, p_price, v_floor, v_floor)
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

-- 엘리베이터 이동: 블록 단위 버튼에서 기준 층 ±5칸, 하루 1회
create or replace function public.move_floor(p_building text, p_floor integer)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  b buildings;
  r residencies;
  v_buttons integer[];
  v_base_idx integer;
  v_target_idx integer;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into b from buildings where id = p_building;
  if not found then raise exception 'unknown_building'; end if;
  select * into r from residencies where user_id = v_uid and building_id = p_building for update;
  if not found then raise exception 'not_resident'; end if;

  v_buttons := public.floor_buttons(b.merged_floor_max, b.max_floor, b.floor_step);
  v_base_idx := array_position(v_buttons, r.base_floor);
  v_target_idx := array_position(v_buttons, p_floor);
  if v_target_idx is null then raise exception 'invalid_floor'; end if;
  if v_base_idx is null or abs(v_target_idx - v_base_idx) > 5 then raise exception 'out_of_range'; end if;
  if p_floor = r.floor then return public.residency_json(r); end if;
  if public.moves_left(r.last_moved_at) < 1 then raise exception 'no_moves_left'; end if;

  update residencies set floor = p_floor, last_moved_at = now(), updated_at = now()
  where user_id = v_uid and building_id = p_building returning * into r;
  return public.residency_json(r);
end;
$$;
