/**
 * 빌딩 추가(0005) — 앱 설정(buildings.ts)과 DB 의 빌딩 목록·층 규칙이 같아야 한다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { BUILDINGS } from '../../src/config/buildings'
// @ts-expect-error JS 모듈 (Vercel 함수)
import { SYMBOLS } from '../../api/quote.js'

const sql = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const U = '00000000-0000-0000-0000-00000000000a'
let db: PGlite

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${U}');
  `)
  for (const f of ['0001_stage2_entry.sql', '0002_stage3_lounge.sql', '0003_stage4_safety.sql', '0004_lobby_board.sql', '0005_more_buildings.sql', '0005_more_buildings.sql']) await db.exec(sql(f))
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U])
  await db.query('select public.claim_nickname($1)', ['개미'])
})

describe('빌딩 10개', () => {
  it('DB 빌딩 목록과 층 규칙이 앱 설정과 같다 (여러 번 실행해도 그대로)', async () => {
    const rows = (await db.query<any>('select id, name, floor_unit, merged_floor_max, max_floor from public.buildings order by id')).rows
    const app = BUILDINGS.map((b) => ({ id: b.id, name: b.name, floor_unit: b.floorUnit, merged_floor_max: b.mergedFloorMax, max_floor: b.maxFloor })).sort((a, b) => a.id.localeCompare(b.id))
    expect(rows).toEqual(app)
  })

  it('새 빌딩에도 평단가로 입주할 수 있다', async () => {
    const r = (await db.query<any>('select public.enter_with_price($1, $2) as r', ['samsungbio', 1_200_000])).rows[0].r
    expect(r.floor).toBe(24) // 1층 = 5만 원
  })

  it('모든 빌딩의 시세 심볼을 시세 프록시가 받는다', () => {
    for (const b of BUILDINGS) expect(SYMBOLS).toContain(b.ticker)
    expect(new Set(BUILDINGS.map((b) => b.ticker)).size).toBe(BUILDINGS.length)
  })
})
