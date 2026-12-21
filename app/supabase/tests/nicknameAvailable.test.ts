/**
 * 12단계 마이그레이션(별명 쓸 수 있는지 확인)을 PGlite 에 적용해 검증한다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'

let db: PGlite
async function as<T = any>(uid: string, sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  const res = await db.query<{ r: T }>(sql, params)
  return res.rows[0]?.r as T
}
const available = (uid: string, n: string) => as<boolean>(uid, 'select public.nickname_available($1) as r', [n])

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${A}'), ('${B}');
  `)
  for (const f of ['0001_stage2_entry', '0002_stage3_lounge', '0003_stage4_safety', '0004_lobby_board', '0005_more_buildings', '0006_building_news', '0007_floor_table', '0008_floor_round', '0009_my_prices', '0010_leave_building', '0011_town_highlights', '0012_nickname_available'])
    await db.exec(read(`${f}.sql`))
  await db.exec(read('0012_nickname_available.sql')) // 다시 실행해도 안전해야 한다
  await as(A, 'select public.claim_nickname($1) as r', ['상한가요정'])
})

describe('별명 쓸 수 있는지', () => {
  it('다른 사람이 쓰는 별명은 안 된다 (대소문자 구분 없이, 로그인 전에도)', async () => {
    expect(await available('', '상한가요정')).toBe(false)
    expect(await available(B, '상한가요정')).toBe(false)
    await as(A, 'select public.claim_nickname($1) as r', ['Gold_Ant'])
    expect(await available('', 'gold_ant')).toBe(false)
  })
  it('아무도 안 쓰는 별명은 된다, 형식이 틀리면 안 된다', async () => {
    expect(await available('', '배당금수집가')).toBe(true)
    expect(await available('', '가')).toBe(false)
    expect(await available('', '띄어 쓰기')).toBe(false)
  })
  it('내가 쓰는 별명은 나에게는 된다', async () => {
    expect(await available(A, 'Gold_Ant')).toBe(true)
  })
  it('anon 에게 실행 권한이 있다', async () => {
    const r = await db.query<{ ok: boolean }>(`select has_function_privilege('anon', 'public.nickname_available(text)', 'execute') as ok`)
    expect(r.rows[0].ok).toBe(true)
  })
})
