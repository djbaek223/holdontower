import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group, Object3D } from 'three'
import { player, useApp } from '../store'
import { PresenceSession, type PresencePeer, type PresenceRoomName } from '../lib/presence'
import { Character, lookOf, swingLimbs } from './Player'

/**
 * 같은 곳(마을, 빌딩 1층 로비)에 있는 다른 입주민 (위치·별명만). 대화·이모트는 층 라운지에서만 한다.
 *  - active 인 동안만 서버 방에 들어가 있다 (마을은 빌딩 밖에 있을 때, 로비는 로비 화면이 떠 있을 때)
 *  - 혼자인 상태로 바로 시작하고 연결은 뒤에서 한다
 *  - 차단한 사람은 보이지 않는다
 *  - 모바일 성능을 위해 내 캐릭터에서 가까운 사람 VISIBLE_MAX 명까지만 그린다 (한 방은 최대 30명)
 */
export const VISIBLE_MAX = 15

type Me = { x: number; z: number; yaw: number }

function PeerView({ session, k, scale, speed }: { session: PresenceSession; k: string; scale: number; speed: number }) {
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
      const step = Math.min(d, Math.max(speed, d * 4) * dt)
      p.x += (dx / d) * step
      p.z += (dz / d) * step
      p.yaw = Math.atan2(dx, dz)
    } else p.yaw += Math.atan2(Math.sin(p.tyaw - p.yaw), Math.cos(p.tyaw - p.yaw)) * Math.min(1, dt * 8)
    node.position.set(p.x, moving ? Math.abs(Math.sin(walk.current)) * 0.06 : 0, p.z)
    node.rotation.y += Math.atan2(Math.sin(p.yaw - node.rotation.y), Math.cos(p.yaw - node.rotation.y)) * Math.min(1, dt * 12)
    walk.current += moving ? dt * 10 : 0
    swingLimbs(limbs.current, moving ? Math.sin(walk.current) * 0.7 : 0, Math.min(1, dt * 14))
  })
  if (!p0) return null
  return (
    <group ref={g} position={[p0.x, 0, p0.z]}>
      <group scale={scale}>
        <Character nickname={p0.nickname} limbs={limbs} look={look} />
      </group>
    </group>
  )
}

export function PresencePeers({
  room,
  options,
  active,
  me,
  scale = 1,
  speed = 5.2,
  peersRef,
}: {
  room: PresenceRoomName
  /** 방 입장 옵션 (로비는 { building }). 바뀌면 다시 들어간다 */
  options: Record<string, unknown>
  active: boolean
  /** 내 위치·방향 (매 프레임 바뀌는 같은 객체) */
  me: Me
  /** 캐릭터 크기 (로비·라운지 사람은 0.8) */
  scale?: number
  /** 걷기 속도 (내 캐릭터와 같게) */
  speed?: number
  /** 다른 사람 위치를 읽어야 하는 곳(예: 로비 엘리베이터 문)에 넘겨줄 자리 */
  peersRef?: React.MutableRefObject<Map<string, PresencePeer> | null>
}) {
  const nickname = useApp((s) => s.nickname ?? '')
  const userId = useApp((s) => s.session?.userId ?? null)
  const blocked = useApp((s) => s.status.blocked)
  const [session, setSession] = useState<PresenceSession | null>(null)
  const [shown, setShown] = useState<string[]>([])
  const optKey = JSON.stringify(options)
  const meRef = useRef(me)
  meRef.current = me

  useEffect(() => {
    if (!active || !userId) return
    const m = meRef.current
    const s = new PresenceSession(room, JSON.parse(optKey), { id: userId, nickname, x: m.x, z: m.z, yaw: m.yaw })
    setSession(s)
    if (peersRef) peersRef.current = s.peers
    void s.join()
    return () => {
      s.leave()
      if (peersRef) peersRef.current = null
      setSession(null)
      setShown([])
    }
  }, [active, userId, nickname, room, optKey, peersRef])

  // 누구를 그릴지: 차단한 사람 빼고, 가까운 순으로 VISIBLE_MAX 명. 사람이 바뀔 때와 1초마다 다시 고른다
  useEffect(() => {
    if (!session) return
    const hidden = new Set(blocked)
    const pick = () => {
      const { x, z } = meRef.current
      const next = [...session.peers.entries()]
        .filter(([, p]) => !hidden.has(p.id))
        .sort(([, a], [, b]) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2))
        .slice(0, VISIBLE_MAX)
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
    const m = meRef.current
    session?.updateMe(m.x, m.z, m.yaw)
  })

  if (!session) return null
  return (
    <>
      {shown.map((k) => (
        <PeerView key={k} session={session} k={k} scale={scale} speed={speed} />
      ))}
    </>
  )
}

/** 마을: 빌딩 밖에 있는 동안만 */
const townMe = {
  get x() {
    return player.position.x
  },
  get z() {
    return player.position.z
  },
  get yaw() {
    return player.yaw
  },
}
const NO_OPTIONS = {}
export function TownPeers() {
  const inside = useApp((s) => s.insideBuilding !== null)
  return <PresencePeers room="town" options={NO_OPTIONS} active={!inside} me={townMe} />
}
