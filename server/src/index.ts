import { defineRoom, defineServer } from 'colyseus'
import { LOCAL_AUTH } from './auth.ts'
import { LoungeRoom } from './LoungeRoom.ts'
import { LobbyRoom, TownRoom } from './PresenceRoom.ts'
import { routes } from './stats.ts'

/**
 * 존버 타운 실시간 서버 (Colyseus). 기본 포트 2567. 층 라운지 방(lounge), 마을 방(town), 빌딩 로비 방(lobby).
 *  SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY : 입장 토큰·이용 제한·입주 층 확인용 (앱 .env.local 의 VITE_ 값을 그대로 읽기도 한다)
 *  LOCAL_AUTH=1 : 토큰 없이 들어오는 로컬 테스트 허용 (개발용, 배포에서는 끈다)
 */
const port = Number(process.env.PORT ?? 2567)

export const server = defineServer({
  rooms: {
    lounge: defineRoom(LoungeRoom).filterBy(['building', 'floor']),
    // 마을·빌딩 로비: 위치·별명만 (채팅·이모트 없음). 30명마다 새 방
    town: defineRoom(TownRoom),
    lobby: defineRoom(LobbyRoom).filterBy(['building']),
  },
  // GET /stats: 지금 접속 현황 (방별 인원수만, 첫 화면용)
  routes,
})

server.listen(port).then(() => {
  console.log(`[realtime] Colyseus 라운지 서버 :${port}${LOCAL_AUTH ? ' (로컬 테스트 입장 허용)' : ''}`)
})
