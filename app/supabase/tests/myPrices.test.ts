/**
 * 9단계 마이그레이션(내 평단가 목록)을 PGlite 에 적용해 검증한다.
 * 본인 기록만, 평단가와 층이 함께 나오고, 로그인하지 않으면 거절한다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const id = (c: string) => `00000000-0000-0000-0000-00000000000${c}`
const A = id('a') // 삼성전자 + SK하이닉스
const B = id('b') // 삼성전자만
const E = id('e') // 입주 안 함

let db: PGlite
async function as<T = any>(uid: string, sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  const res = await db.query<{ r: T }>(sql, params)
  return res.rows[0]?.r as T
}
const mine = (uid: string) => as<any[]>(uid, 'select public.my_residencies() as r')

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${A}'), ('${B}'), ('${E}');
  `)
  for (const f of ['0001_stage2_entry', '0002_stage3_lounge', '0003_stage4_safety', '0004_lobby_board', '0005_more_buildings', '0006_building_news', '0007_floor_table', '0008_floor_round', '0009_my_prices'])
    await db.exec(read(`${f}.sql`))
  await db.exec(read('0009_my_prices.sql')) // 다시 실행해도 안전해야 한다
  for (const [uid, nick, b, price] of [[A, '개미A', 'samsung', 175900], [A, '개미A', 'skhynix', 1165000], [B, '개미B', 'samsung', 300000]] as const) {
    await as(uid, 'select public.claim_nickname($1) as r', [nick]).catch(() => {})
    await as(uid, 'select public.enter_with_price($1, $2) as r', [b, price])
  }
})

describe('내 평단가 목록', () => {
  it('내가 입력한 평단가와 층을 모두 돌려준다', async () => {
    const rows = await mine(A)
    expect(rows).toHaveLength(2)
    const by = Object.fromEntries(rows.map((r) => [r.buildingId, r]))
    expect(by.samsung).toMatchObject({ avgPrice: 175900, floor: 18, baseFloor: 18 })
    expect(by.skhynix).toMatchObject({ avgPrice: 1165000, floor: 120, baseFloor: 120 })
  })
  it('다른 사람의 평단가는 섞이지 않는다', async () => {
    const rows = await mine(B)
    expect(rows).toEqual([expect.objectContaining({ buildingId: 'samsung', avgPrice: 300000 })])
  })
  it('입주하지 않았으면 빈 목록, 로그인하지 않으면 거절', async () => {
    expect(await mine(E)).toEqual([])
    await expect(as('', 'select public.my_residencies() as r')).rejects.toThrow('not_authenticated')
  })
})
