/**
 * 층별 최근 대화 (메모리에만, DB 에 저장하지 않는다).
 * 빈 라운지에 들어온 사람도 방금 오간 대화를 볼 수 있게, 층마다 최근 20개를 30분 동안만 들고 있다.
 * 서버가 다시 시작되면 사라진다. 이미 서버 검사(개인정보·평단가·권유 차단, 금칙어 가림)를 통과한 말만 담긴다.
 */
export const RECENT_MAX = 20
export const RECENT_TTL_MS = 30 * 60_000

export type RecentLine = { id: string; nickname: string; text: string; at: number }

export class RecentChat {
  private floors = new Map<string, RecentLine[]>()
  constructor(
    private max = RECENT_MAX,
    private ttl = RECENT_TTL_MS,
  ) {}

  add(key: string, line: RecentLine) {
    const list = this.fresh(key, line.at)
    list.push(line)
    if (list.length > this.max) list.splice(0, list.length - this.max)
    this.floors.set(key, list)
  }

  /** 30분 안의 대화 (오래된 것부터) */
  get(key: string, now = Date.now()): RecentLine[] {
    return [...this.fresh(key, now)]
  }

  private fresh(key: string, now: number) {
    const list = (this.floors.get(key) ?? []).filter((l) => now - l.at < this.ttl)
    if (list.length) this.floors.set(key, list)
    else this.floors.delete(key)
    return list
  }
}
