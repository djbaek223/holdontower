/**
 * 13단계 마이그레이션(빌딩별 입주민 수)을 PGlite 에 적용해 검증한다.
 * 로그인 없이 읽을 수 있고, 숫자(인원)만 돌려준다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const ids = ['a', 'b', 'c', 'd', 'e'].map((c) => `00000000-0000-0000-0000-00000000000${c}`)

let db: PGlite
async function as<T = any>(uid: string, sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  const res = await db.query<{ r: T }>(sql, params)
  return res.rows[0]?.r as T
}
const stats = () => as('', 'select public.building_stats() as r')

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ${ids.map((i) => `('${i}')`).join(', ')};
  `)
  for (const f of ['0001_stage2_entry', '0002_stage3_lounge', '0003_stage4_safety', '0004_lobby_board', '0005_more_buildings', '0006_building_news', '0007_floor_table', '0008_floor_round', '0009_my_prices', '0010_leave_building', '0011_town_highlights', '0012_nickname_available', '0013_building_stats'])
    await db.exec(read(`${f}.sql`))
  await db.exec(read('0013_building_stats.sql')) // 다시 실행해도 안전해야 한다
})

describe('빌딩별 입주민 수', () => {
  it('입주민이 없으면 빈 목록', async () => {
    expect(await stats()).toEqual([])
  })
  it('빌딩별 인원과 가장 붐비는 층 (로그인 없이)', async () => {
    const rows: [number, string, number][] = [
      [0, 'samsung', 170000], // 17층
      [1, 'samsung', 171000], // 17층
      [2, 'samsung', 300000], // 옥상
      [3, 'skhynix', 1165000],
      [4, 'skhynix', 2000000],
    ]
    for (const [i, b, price] of rows) {
      await as(ids[i], 'select public.claim_nickname($1) as r', [`이웃${i}`]).catch(() => {})
      await as(ids[i], 'select public.enter_with_price($1, $2) as r', [b, price])
    }
    const s = await stats()
    expect(s).toHaveLength(2)
    expect(s[0]).toEqual({ buildingId: 'samsung', residents: 3, topFloor: 17 })
    expect(s[1].buildingId).toBe('skhynix')
    expect(s[1].residents).toBe(2)
    expect(JSON.stringify(s)).not.toMatch(/avg|price|이웃|0000/) // 숫자만 나간다
  })
  it('anon 에게 실행 권한이 있다', async () => {
    const r = await db.query<{ ok: boolean }>(`select has_function_privilege('anon', 'public.building_stats()', 'execute') as ok`)
    expect(r.rows[0].ok).toBe(true)
  })
})
