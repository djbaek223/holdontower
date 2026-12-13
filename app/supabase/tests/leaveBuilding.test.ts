/**
 * 10단계 마이그레이션(평단가 삭제 = 퇴거)을 PGlite 에 적용해 검증한다.
 * 지우면 입주 기록이 사라지고, 다시 입주할 때 층이 달라지면 하루 1번 규칙이 그대로 적용된다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const id = (c: string) => `00000000-0000-0000-0000-00000000000${c}`
const A = id('a')
const B = id('b')
const C = id('c')

let db: PGlite
async function as<T = any>(uid: string, sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  const res = await db.query<{ r: T }>(sql, params)
  return res.rows[0]?.r as T
}
const enter = (uid: string, b: string, price: number) => as<any>(uid, 'select public.enter_with_price($1, $2) as r', [b, price])
const leave = (uid: string, b: string) => as(uid, 'select public.leave_building($1) as r', [b])
const mine = (uid: string, b: string) => as<any>(uid, 'select public.my_residency($1) as r', [b])

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}');
  `)
  for (const f of ['0001_stage2_entry', '0002_stage3_lounge', '0003_stage4_safety', '0004_lobby_board', '0005_more_buildings', '0006_building_news', '0007_floor_table', '0008_floor_round', '0009_my_prices', '0010_leave_building'])
    await db.exec(read(`${f}.sql`))
  await db.exec(read('0010_leave_building.sql')) // 다시 실행해도 안전해야 한다
  for (const [uid, nick] of [[A, '개미A'], [B, '개미B'], [C, '개미C']]) await as(uid, 'select public.claim_nickname($1) as r', [nick])
})

describe('평단가 삭제 (퇴거)', () => {
  it('지우면 그 빌딩 입주 기록만 사라진다', async () => {
    await enter(A, 'samsung', 175900)
    await enter(A, 'skhynix', 1165000)
    await leave(A, 'samsung')
    expect(await mine(A, 'samsung')).toBeNull()
    expect(await mine(A, 'skhynix')).toMatchObject({ floor: 120 })
    expect((await as<any[]>(A, 'select public.my_residencies() as r')).map((r) => r.buildingId)).toEqual(['skhynix'])
  })
  it('입주하지 않은 빌딩·로그인 안 함은 거절', async () => {
    await expect(leave(A, 'samsung')).rejects.toThrow('not_resident')
    await expect(leave('', 'samsung')).rejects.toThrow('not_authenticated')
  })
  it('같은 층으로 다시 입주하면 이동 횟수가 그대로 남는다', async () => {
    await enter(B, 'samsung', 175900) // 18층
    await leave(B, 'samsung')
    expect(await enter(B, 'samsung', 180000)).toMatchObject({ floor: 18, moves_left: 1 })
  })
  it('다른 층으로 다시 입주하면 그날 한 번 쓴 것으로 치고, 이미 썼으면 거절', async () => {
    await enter(C, 'samsung', 175900) // 18층
    await leave(C, 'samsung')
    expect(await enter(C, 'samsung', 250000)).toMatchObject({ floor: 25, moves_left: 0 })
    await leave(C, 'samsung')
    await expect(enter(C, 'samsung', 175900)).rejects.toThrow('no_moves_left')
    expect(await enter(C, 'samsung', 250000)).toMatchObject({ floor: 25, moves_left: 0 })
  })
})
