-- 8단계: 평단가 → 층 계산을 소수점 내림에서 반올림으로 (175,900원 → 18층, 174,999원 → 17층)
-- src/lib/floor.ts calcFloor 와 같은 계산. 하단 통합·상단 단위(블록)·옥상 규칙은 0007 그대로.
-- 기존 입주민 층도 새 계산으로 다시 맞춘다 (바뀐 사람만, 지금 머무는 층도 평단가 기준 층으로).
-- 0007 다음에 SQL Editor 에서 실행. 여러 번 실행해도 안전하다.

create or replace function public.calc_floor(p_price bigint, p_unit integer, p_merged integer, p_max integer, p_step integer)
returns integer language sql immutable as $$
  with r as (select greatest(1, round(p_price::numeric / p_unit))::integer as raw)
  select case
    when r.raw > p_max then p_max + 1
    when r.raw <= p_merged then 1
    else least(p_max, p_merged + ceil((r.raw - p_merged)::numeric / greatest(1, p_step))::integer * greatest(1, p_step))
  end
  from r
$$;

update public.residencies r
set base_floor = public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step),
    floor = public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step),
    updated_at = now()
from public.buildings b
where b.id = r.building_id
  and (r.base_floor, r.floor) is distinct from (
    public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step),
    public.calc_floor(r.avg_price, b.floor_unit, b.merged_floor_max, b.max_floor, b.floor_step));
