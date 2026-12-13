-- 5단계: 마을에 빌딩 8개 추가 (app/src/config/buildings.ts 와 같은 값)
-- 층 단위·통합 저층·최고층은 프로토타입 임시값 (확정 필요). 0004 다음에 SQL Editor 에서 실행한다.
insert into public.buildings (id, name, floor_unit, merged_floor_max, max_floor) values
  ('sksquare', 'SK스퀘어', 10000, 10, 60),
  ('lges', 'LG에너지솔루션', 10000, 20, 80),
  ('semco', '삼성전기', 10000, 10, 60),
  ('samsungbio', '삼성바이오로직스', 50000, 10, 50),
  ('hyundai', '현대자동차', 10000, 15, 60),
  ('samsunglife', '삼성생명', 10000, 5, 40),
  ('kbfinancial', 'KB금융', 10000, 5, 40),
  ('celltrion', '셀트리온', 10000, 10, 50)
on conflict (id) do update set
  name = excluded.name,
  floor_unit = excluded.floor_unit,
  merged_floor_max = excluded.merged_floor_max,
  max_floor = excluded.max_floor;
