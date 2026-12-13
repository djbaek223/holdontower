/**
 * 빌딩 10개 (0005 추가, 0007 층 단가·구분표, 0008 반올림) — 앱 설정(buildings.ts)과 DB 의 빌딩 목록·층 규칙이 같고,
 * DB 의 층 계산(calc_floor·floor_buttons)이 앱(lib/floor.ts)과 같은 답을 내야 한다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { BUILDINGS, getBuilding } from '../../src/config/buildings'
import { calcFloor, floorButtons, floorNumber } from '../../src/lib/floor'
// @ts-expect-error JS 모듈 (Vercel 함수)
import { SYMBOLS } from '../../api/quote.js'

const sql = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const U = '00000000-0000-0000-0000-00000000000a'
const V = '00000000-0000-0000-0000-00000000000b'
let db: PGlite

async function as<T = any>(uid: string, q: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  return (await db.query<{ r: T }>(q, params)).rows[0]?.r as T
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${U}'), ('${V}');
  `)
  for (const f of ['0001_stage2_entry.sql', '0002_stage3_lounge.sql', '0003_stage4_safety.sql', '0004_lobby_board.sql', '0005_more_buildings.sql', '0006_building_news.sql'])
    await db.exec(sql(f))
  await as(U, 'select public.claim_nickname($1) as r', ['개미'])
  await as(V, 'select public.claim_nickname($1) as r', ['고래'])
  // 0007 전에 입주해 둔 사람: 옛 규칙의 층이 새 규칙으로 다시 계산돼야 한다
  await as(U, 'select public.enter_with_price($1, $2) as r', ['skhynix', 1_165_000]) // 옛 규칙: 116층
  await as(V, 'select public.enter_with_price($1, $2) as r', ['samsunglife', 120_000])
  await as(V, 'select public.post_news($1, $2, $3) as r', ['samsunglife', '삼성생명 소식', null])
  await as(V, 'select public.enter_with_price($1, $2) as r', ['samsung', 175_900]) // 옛 규칙: 17층
  await db.exec(sql('0007_floor_table.sql'))
  await db.exec(sql('0007_floor_table.sql')) // 다시 실행해도 안전해야 한다
  await db.exec(sql('0008_floor_round.sql'))
  await db.exec(sql('0008_floor_round.sql'))
})

describe('빌딩 10개', () => {
  it('DB 빌딩 목록과 층 규칙이 앱 설정과 같다', async () => {
    const rows = (await db.query<any>('select id, name, floor_unit, merged_floor_max, max_floor, floor_step from public.buildings order by id')).rows
    const app = BUILDINGS.map((b) => ({ id: b.id, name: b.name, floor_unit: b.floorUnit, merged_floor_max: b.mergedFloorMax, max_floor: b.maxFloor, floor_step: b.floorStep })).sort((a, b) =>
      a.id.localeCompare(b.id),
    )
    expect(rows).toEqual(app)
  })

  it('통합 위 층 수는 상단 단위로 나누어떨어진다 (표의 총 블록 수)', () => {
    const blocks = Object.fromEntries(BUILDINGS.map((b) => [b.id, 1 + (b.maxFloor - b.mergedFloorMax) / b.floorStep]))
    expect(blocks).toEqual({ kbfinancial: 18, samsung: 18, celltrion: 13, hyundai: 15, samsungcnt: 16, lges: 18, sksquare: 16, semco: 19, skhynix: 13, samsungbio: 16 })
  })

  it('DB 층 계산과 엘리베이터 버튼이 앱과 같다 (모든 빌딩, 여러 평단가)', async () => {
    for (const b of BUILDINGS) {
      const prices = [1, 4_999, 5_000, 14_999, 15_000, 9_999, 10_000, b.mergedFloorMax * 10_000 + 4_999, b.mergedFloorMax * 10_000 + 5_000, b.maxFloor * 10_000 + 4_999, b.maxFloor * 10_000 + 5_000, b.mergedFloorMax * 10_000 + 9_999, (b.mergedFloorMax + 1) * 10_000, b.maxFloor * 10_000 + 9_999, (b.maxFloor + 1) * 10_000]
      for (let p = 10_000; p < (b.maxFloor + 3) * 10_000; p += 7_777) prices.push(p)
      for (const p of prices) {
        const dbFloor = (await db.query<any>('select public.calc_floor($1, $2, $3, $4, $5) as f', [p, b.floorUnit, b.mergedFloorMax, b.maxFloor, b.floorStep])).rows[0].f
        expect([b.id, p, dbFloor]).toEqual([b.id, p, floorNumber(calcFloor(p, b), b)])
      }
      const btn = (await db.query<any>('select public.floor_buttons($1, $2, $3) as f', [b.mergedFloorMax, b.maxFloor, b.floorStep])).rows[0].f
      expect(btn).toEqual(floorButtons(b))
    }
  })

  it('표의 예: 셀트리온 ~10F, 12F … 34F / SK하이닉스 ~60F, 70F … 180F', () => {
    expect(floorButtons(getBuilding('celltrion'))).toEqual([1, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 35])
    expect(floorButtons(getBuilding('skhynix')).slice(0, 4)).toEqual([1, 70, 80, 90])
    expect(floorNumber(calcFloor(217_500, getBuilding('celltrion')), getBuilding('celltrion'))).toBe(22) // 21층 → 22F 블록
    expect(floorNumber(calcFloor(1_165_000, getBuilding('skhynix')), getBuilding('skhynix'))).toBe(120) // 116층 → 120F 블록
  })

  it('기존 입주민 층을 새 규칙으로 다시 계산한다', async () => {
    const r = await as<any>(U, 'select public.my_residency($1) as r', ['skhynix'])
    expect(r).toMatchObject({ floor: 120, base_floor: 120 })
    expect(await as<any>(V, 'select public.my_residency($1) as r', ['samsung'])).toMatchObject({ floor: 18, base_floor: 18 }) // 17.59 → 반올림 18
  })

  it('입주·엘리베이터가 블록 단위로 움직인다', async () => {
    const r = await as<any>(V, 'select public.enter_with_price($1, $2) as r', ['celltrion', 217_500])
    expect(r.floor).toBe(22)
    await expect(as(V, 'select public.move_floor($1, $2) as r', ['celltrion', 23])).rejects.toThrow('invalid_floor')
    expect((await as<any>(V, 'select public.move_floor($1, $2) as r', ['celltrion', 26])).floor).toBe(26)
  })

  it('삼성생명을 삼성물산으로 교체한다 (삼성생명 입주·소식 삭제)', async () => {
    const left = (await db.query<any>(`select
      (select count(*) from public.buildings where id = 'samsunglife')::int as b,
      (select count(*) from public.residencies where building_id = 'samsunglife')::int as r,
      (select count(*) from public.news_posts where building_id = 'samsunglife')::int as n`)).rows[0]
    expect(left).toEqual({ b: 0, r: 0, n: 0 })
    expect((await as<any>(V, 'select public.enter_with_price($1, $2) as r', ['samsungcnt', 296_500])).floor).toBe(30)
  })

  it('모든 빌딩의 시세 심볼을 시세 프록시가 받는다', () => {
    for (const b of BUILDINGS) expect(SYMBOLS).toContain(b.ticker)
    expect(new Set(BUILDINGS.map((b) => b.ticker)).size).toBe(BUILDINGS.length)
  })
})
