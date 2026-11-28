import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group, Object3D } from 'three'
import { player, useApp } from '../store'
import { TownSession } from '../lib/town'
import { Character, lookOf } from './Player'
import { swingLimbs } from './LobbyScene'

/**
 * 마을의 다른 입주민 (위치·별명만). 대화·이모트는 층 라운지에서만 한다.
 *  - 마을에 있는 동안만 서버 마을 방에 들어가 있고, 빌딩에 들어가면 나온다
 *  - 차단한 사람은 보이지 않는다
 *  - 모바일 성능을 위해 내 캐릭터에서 가까운 사람 TOWN_VISIBLE 명까지만 그린다 (한 방은 최대 30명)
 */
export const TOWN_VISIBLE = 15
const SPEED = 5.2 // 내 캐릭터와 같은 걷기 속도

function TownPeerView({ session, k }: { session: TownSession; k: string }) {
  const g = useRef<Group>(null)
  const limbs = useRef<Object3D[]>([])
  const walk = useRef(0)
  const p0 = session.peers.get(k)
  const id = p0?.id ?? k
  const look = useMemo(() => lookOf(id), [id]) // 계정 번호로 정한 모습 (어느 화면에서 봐도 같다)
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const p = session.peers.get(k)
    const node = g.current
    if (!p || !node) return
    const dx = p.tx - p.x
    const dz = p.tz - p.z
    const d = Math.hypot(dx, dz)
    const moving = d > 0.05
    if (d > 8) {
      // 너무 멀리 떨어졌으면(순간 이동·재접속) 바로 맞춘다
      p.x = p.tx
      p.z = p.tz
    } else if (moving) {
      const step = Math.min(d, Math.max(SPEED, d * 4) * dt)
      p.x += (dx / d) * step
      p.z += (dz / d) * step
      p.yaw = Math.atan2(dx, dz)
    } else p.yaw += Math.atan2(Math.sin(p.tyaw - p.yaw), Math.cos(p.tyaw - p.yaw)) * Math.min(1, dt * 8)
    node.position.set(p.x, moving ? Math.abs(Math.sin(walk.current)) * 0.08 : 0, p.z)
    node.rotation.y += Math.atan2(Math.sin(p.yaw - node.rotation.y), Math.cos(p.yaw - node.rotation.y)) * Math.min(1, dt * 12)
    walk.current += moving ? dt * 10 : 0
    swingLimbs(limbs.current, moving ? Math.sin(walk.current) * 0.7 : 0, Math.min(1, dt * 14))
  })
  if (!p0) return null
  return (
    <group ref={g} position={[p0.x, 0, p0.z]}>
      <Character nickname={p0.nickname} limbs={limbs} look={look} />
    </group>
  )
}

export function TownPeers({ nickname }: { nickname: string }) {
  const inside = useApp((s) => s.insideBuilding !== null)
  const userId = useApp((s) => s.session?.userId ?? null)
  const blocked = useApp((s) => s.status.blocked)
  const [session, setSession] = useState<TownSession | null>(null)
  const [shown, setShown] = useState<string[]>([])

  // 마을에 있는 동안만 접속 (빌딩 안에서는 나간다). 혼자인 상태로 바로 시작하고 연결은 뒤에서
  useEffect(() => {
    if (inside || !userId) return
    const s = new TownSession({ id: userId, nickname, x: player.position.x, z: player.position.z, yaw: player.yaw })
    setSession(s)
    void s.join()
    return () => {
      s.leave()
      setSession(null)
      setShown([])
    }
  }, [inside, userId, nickname])

  // 누구를 그릴지: 차단한 사람 빼고, 가까운 순으로 TOWN_VISIBLE 명. 사람이 바뀔 때와 1초마다 다시 고른다
  useEffect(() => {
    if (!session) return
    const hidden = new Set(blocked)
    const pick = () => {
      const { x, z } = player.position
      const next = [...session.peers.entries()]
        .filter(([, p]) => !hidden.has(p.id))
        .sort(([, a], [, b]) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2))
        .slice(0, TOWN_VISIBLE)
        .map(([k]) => k)
        .sort()
      setShown((prev) => (prev.length === next.length && prev.every((k, i) => k === next[i]) ? prev : next))
    }
    pick()
    const off = session.subscribe(pick)
    const t = window.setInterval(pick, 1000)
    return () => {
      off()
      window.clearInterval(t)
    }
  }, [session, blocked])

  useFrame(() => {
    session?.updateMe(player.position.x, player.position.z, player.yaw)
  })

  if (!session) return null
  return (
    <>
      {shown.map((k) => (
        <TownPeerView key={k} session={session} k={k} />
      ))}
    </>
  )
}
