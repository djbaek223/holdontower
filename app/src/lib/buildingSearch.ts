import { BUILDINGS, type BuildingConfig, type BuildingId } from '../config/buildings'

/**
 * 마을 빌딩 검색: 종목명, 종목 코드(005930), 초성(ㅅㅅㅈㅈ), 흔히 부르는 이름(삼전, 하이닉스, samsung)으로 찾는다.
 * 초성과 글자를 섞어 써도 된다 (예: 삼ㅅ → 삼성전자, 삼성전기, 삼성물산 …).
 */

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const isCho = (c: string) => CHO.includes(c)

/** 글자의 초성 (한글 음절이 아니면 그대로) */
export function choseong(ch: string): string {
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return ch
  return CHO[Math.floor(code / 588)]
}

/** 비교용: 공백·점·하이픈을 빼고 소문자로 */
export const normalize = (s: string) => s.toLowerCase().replace(/[\s.\-·]/g, '')

/** 흔히 부르는 이름 (줄임말·영문) */
const ALIASES: Record<BuildingId, string[]> = {
  samsung: ['삼전', 'samsung', 'samsungelectronics'],
  skhynix: ['하이닉스', '하닉', 'hynix', 'skhynix'],
  sksquare: ['sksquare', '스퀘어'],
  lges: ['엘지에너지솔루션', '엘지엔솔', 'lg엔솔', '엔솔', 'lges', 'lgenergysolution'],
  semco: ['semco', 'samsungelectromechanics'],
  samsungbio: ['삼바', '삼성바이오', 'samsungbiologics'],
  hyundai: ['현차', 'hyundai', 'hyundaimotor'],
  samsungcnt: ['samsungcnt', 'c&t'],
  kbfinancial: ['kb', '케이비', '국민은행', 'kbfinancial'],
  celltrion: ['celltrion'],
}

/** text 의 어딘가에서 query 가 시작하면 그 위치 (초성 글자는 그 초성을 가진 음절과 맞는다), 없으면 -1 */
export function matchAt(text: string, query: string): number {
  if (!query) return 0
  outer: for (let i = 0; i + query.length <= text.length; i++) {
    for (let j = 0; j < query.length; j++) {
      const q = query[j]
      const t = text[i + j]
      if (q === t) continue
      if (isCho(q) && choseong(t) === q) continue
      // 아직 받침을 치는 중인 마지막 글자: '삼서' 처럼 다음 음절의 일부일 수 있다
      if (j === query.length - 1 && partialSyllable(q, t)) continue
      continue outer
    }
    return i
  }
  return -1
}

/** 입력 중인 음절 q 가 t 의 앞부분인가 (서 → 성, 삼 → 삼) */
function partialSyllable(q: string, t: string): boolean {
  const a = q.charCodeAt(0) - 0xac00
  const b = t.charCodeAt(0) - 0xac00
  if (a < 0 || a > 11171 || b < 0 || b > 11171) return false
  // 받침 없는 q 와 초성·중성이 같으면 앞부분
  return a % 28 === 0 && Math.floor(a / 28) === Math.floor(b / 28)
}

export type SearchHit = { building: BuildingConfig; /** 작을수록 잘 맞음 */ score: number }

/** 검색어에 맞는 빌딩을 잘 맞는 순서로. 빈 검색어면 빈 목록 */
export function searchBuildings(query: string, list: BuildingConfig[] = BUILDINGS): SearchHit[] {
  const q = normalize(query)
  if (!q) return []
  const hits: SearchHit[] = []
  for (const b of list) {
    const name = normalize(b.name)
    let score = Infinity
    const at = matchAt(name, q)
    if (at === 0) score = 0
    else if (at > 0) score = 1 + at / 100
    if (/^\d+$/.test(q) && b.code.includes(q)) score = Math.min(score, b.code.startsWith(q) ? 0.5 : 1.5)
    if (normalize(b.ticker).startsWith(q)) score = Math.min(score, 0.5)
    for (const a of ALIASES[b.id] ?? []) {
      const k = matchAt(normalize(a), q)
      if (k >= 0) score = Math.min(score, k === 0 ? 2 : 3)
    }
    if (score < Infinity) hits.push({ building: b, score })
  }
  // 같은 점수면 설정 순서 (대표 종목이 먼저)
  return hits.sort((a, b) => a.score - b.score || list.indexOf(a.building) - list.indexOf(b.building))
}
