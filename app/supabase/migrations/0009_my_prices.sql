-- 9단계: 내 정보에서 내가 입력한 평단가 목록을 본다.
-- 평단가는 여전히 본인에게만 돌려준다 (다른 사람의 평단가는 어떤 함수로도 나가지 않는다).
-- 다시 실행해도 안전하다.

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
      'updatedAt', r.updated_at
    ) order by r.updated_at desc)
    from residencies r
    where r.user_id = v_uid
  ), '[]'::json);
end;
$$;

revoke all on function public.my_residencies() from public, anon;
grant execute on function public.my_residencies() to authenticated;
