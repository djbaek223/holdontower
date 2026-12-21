import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ api: { mode: 'local' } }))
const { LoungeSession } = await import('./lounge')

describe('라운지 최근 대화 (history)', () => {
  it('들어오기 전 대화를 앞에 붙이고, 막힌 말·차단한 사람은 뺀다', () => {
    const s = new LoungeSession('samsung', 17, { id: 'me', nickname: '나', x: 0, z: 0, yaw: 0 })
    s.setBlocked(['bad'])
    const now = Date.now()
    ;(s as any).loadHistory({
      now,
      lines: [
        { id: 'a', nickname: '개미A', text: '안녕하세요', at: now - 5 * 60_000 },
        { id: 'bad', nickname: '차단', text: '보이면 안 됨', at: now - 4 * 60_000 },
        { id: 'b', nickname: '개미B', text: '연락 010-1234-5678', at: now - 3 * 60_000 },
        { id: 'me', nickname: '나', text: '내가 한 말', at: now - 60_000 },
      ],
    })
    expect(s.log.map((l) => l.text)).toEqual(['안녕하세요', '내가 한 말'])
    expect(s.log.every((l) => l.past)).toBe(true)
    expect(s.log[1].mine).toBe(true)
    expect(performance.now() - s.log[0].at).toBeGreaterThan(4.9 * 60_000)
  })
  it('이상한 값은 무시한다', () => {
    const s = new LoungeSession('samsung', 17, { id: 'me', nickname: '나', x: 0, z: 0, yaw: 0 })
    ;(s as any).loadHistory({ lines: 'x' })
    ;(s as any).loadHistory({})
    expect(s.log).toEqual([])
  })
})
