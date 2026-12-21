/** 별명 규칙: 2~12자의 한글, 영문, 숫자, _ (서버 claim_nickname 과 같은 규칙) */
export const NICK_RE = /^[가-힣a-zA-Z0-9_]{2,12}$/

/** 앞말: 주식 용어 (밝은 쪽 위주) */
export const STOCK_WORDS = [
  '상한가', '배당금', '우상향', '장투', '단타', '존버', '물타기', '불타기', '익절', '떡상',
  '양봉', '신고가', '저점매수', '분할매수', '적립식', '복리', '시드', '공모주', '따상', '갭상승',
  '반등', '거래량', '호가창', '차트', '주봉', '월봉', '자사주', '우량주', '성장주', '가치주',
  '배당주', '코스피', '코스닥', '나스닥', '매수벽', '장마감', '동시호가', '골든크로스', '정배열', '눌림목',
  '돌파매매', '평단', '수익률', '시총', '액면분할', '무상증자', '종가베팅', '스윙', '모멘텀', '포트폴리오',
]
/** 뒷말: 사람·동물 */
export const PERSONAS = [
  '요정', '수집가', '장인', '마스터', '지킴이', '요원', '탐험가', '연구원', '꿈나무', '수호자',
  '대장', '러버', '달인', '신동', '박사', '사냥꾼', '전도사', '기사', '선장', '농부',
  '다람쥐', '고래', '개미', '부엉이', '탐정', '감별사', '조련사', '여행자', '마법사', '천재',
]

/**
 * '상한가요정', '배당금수집가' 같은 주식 별명을 만든다.
 * avoid 에 든 별명(이미 보여 준 것, 이미 쓰는 것)은 건너뛰고, 조합이 다 막히면 끝에 숫자를 붙인다.
 * rand 는 테스트에서 고정값을 넣기 위한 인자.
 */
export function suggestNickname(rand: () => number = Math.random, avoid: ReadonlySet<string> = new Set()): string {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length) % list.length]
  const taken = (n: string) => avoid.has(n.toLowerCase())
  for (let i = 0; i < 40; i++) {
    const name = `${pick(STOCK_WORDS)}${pick(PERSONAS)}`
    if (NICK_RE.test(name) && !taken(name)) return name
  }
  for (let i = 0; i < 200; i++) {
    const base = `${pick(STOCK_WORDS)}${pick(PERSONAS)}`.slice(0, 10)
    const name = `${base}${10 + (Math.floor(rand() * 90) % 90)}`
    if (NICK_RE.test(name) && !taken(name)) return name
  }
  return `개미${Date.now() % 1_000_000}`
}

/**
 * 다른 사람이 쓰지 않는 별명을 골라 준다.
 * isAvailable 로 몇 개를 확인해 보고, 확인할 수 없으면(서버 함수 없음·오프라인) 겹치지 않을 만한 것을 그대로 준다.
 * shown 은 이 화면에서 이미 보여 준 별명 (다시 누르면 다른 별명이 나오게).
 */
export async function suggestUniqueNickname(isAvailable: (n: string) => Promise<boolean>, shown: Set<string>, rand: () => number = Math.random) {
  const avoid = new Set(shown)
  for (let i = 0; i < 6; i++) {
    const name = suggestNickname(rand, avoid)
    avoid.add(name.toLowerCase())
    let ok = true
    try {
      ok = await isAvailable(name)
    } catch {
      ok = true // 확인할 수 없으면 일단 보여 주고, 들어갈 때 서버가 한 번 더 막는다
    }
    if (ok) {
      shown.add(name.toLowerCase())
      return name
    }
  }
  const name = suggestNickname(rand, avoid)
  shown.add(name.toLowerCase())
  return name
}
