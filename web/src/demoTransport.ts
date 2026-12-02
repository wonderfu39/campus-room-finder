import sample from './demo-day.json'
import {
  ApiError,
  time,
  type Booking,
  type Plan,
  type Role,
  type Room,
  type Session,
} from './model'

type Calendar = Omit<Room, 'eligible' | 'available_until'>
type Period = { room_id: string; start: number; end: number }
type Occupancy = Period & { title: string }
type Follow = Period & { id: number; owner: string }
type Message = {
  id: number
  owner: string
  room_id: string
  plan_id: number | null
  message: string
}

function unavailable(message: string, status: number): never {
  throw new ApiError(message, status)
}

function freeUntil(room: Calendar, start: number) {
  if (start < room.opens || start >= room.closes) return null
  for (const slot of room.slots) {
    if (start >= slot.start && start < slot.end) return null
    if (slot.start > start) return slot.start
  }
  return room.closes
}

function covers(room: Calendar, start: number, end: number) {
  const until = freeUntil(room, start)
  return until !== null && until >= end
}

function splitRoutes(rooms: Calendar[], start: number, end: number) {
  const routes = []
  const walk = 5
  if (rooms.some((room) => covers(room, start, end))) return []
  for (const first of rooms) {
    const until = freeUntil(first, start)
    if (until === null) continue
    const departure = Math.min(until, end - walk - 1)
    if (departure <= start) continue
    const arrival = departure + walk
    for (const second of rooms) {
      if (second.id === first.id || !covers(second, arrival, end)) continue
      routes.push({
        first: first.id,
        second: second.id,
        start,
        end,
        switch_at: departure,
        arrival_at: arrival,
        walk_minutes: walk,
        floor_distance: Math.abs(first.floor - second.floor),
      })
    }
  }
  return routes.sort(
    (a, b) =>
      a.floor_distance - b.floor_distance ||
      b.switch_at - a.switch_at ||
      a.first.localeCompare(b.first) ||
      a.second.localeCompare(b.second),
  )
}

function bounds(start: number, end: number) {
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end > 1440 ||
    start >= end
  ) {
    unavailable('结束时间须晚于开始时间，且应在同一天内。', 422)
  }
}

function describe(follow: Follow, rooms: Calendar[]): Plan {
  const room = rooms.find((room) => room.id === follow.room_id)!
  const switchAt = freeUntil(room, follow.start) ?? follow.start
  const affected = switchAt < follow.end
  const alternatives = affected
    ? rooms
        .filter((r) => r.id !== room.id && covers(r, switchAt, follow.end))
        .sort(
          (a, b) =>
            Math.abs(a.floor - room.floor) - Math.abs(b.floor - room.floor) ||
            a.id.localeCompare(b.id),
        )
    : []
  return {
    id: follow.id,
    room_id: room.id,
    start: follow.start,
    end: follow.end,
    status: affected ? 'affected' : 'following',
    switch_at: affected ? switchAt : null,
    alternatives: alternatives.map((r) => r.id),
  }
}

/** One private demo day in this tab. Reloading creates a fresh calendar. */
export function createDemoTransport(initialRooms: Calendar[] = sample[0].rooms) {
  const rooms = structuredClone(initialRooms)
  const follows = new Map<string, Follow>()
  const requests: Booking[] = []
  const approvedSlots = new Map<number, number>()
  const notices: Message[] = []
  let session: Session | null = null
  let nextPlan = 1,
    nextRequest = 1,
    nextNotice = 1
  let nextSlot = 1 + Math.max(0, ...rooms.flatMap((r) => r.slots.map((s) => s.id)))
  const roomFor = (id: string) =>
    rooms.find((room) => room.id === id) ?? unavailable('教室不存在', 404)
  function period(body: Record<string, unknown>): Period {
    const room = roomFor(String(body.room_id))
    const start = Number(body.start),
      end = Number(body.end)
    bounds(start, end)
    if (start < room.opens || end > room.closes) unavailable('时段超出教室开放时间', 422)
    return { room_id: room.id, start, end }
  }
  function occupancy(body: Record<string, unknown>): Occupancy {
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    if (!title || title.length > 100) unavailable('请填写 1 至 100 字的用室事项。', 422)
    return { ...period(body), title }
  }
  function book(data: Occupancy) {
    const room = roomFor(data.room_id)
    const conflict = room.slots.find((s) => s.start < data.end && s.end > data.start)
    if (conflict) {
      const overlapStart = time(Math.max(data.start, conflict.start)),
        overlapEnd = time(Math.min(data.end, conflict.end))
      unavailable('同一教室已有重叠安排（' + overlapStart + '–' + overlapEnd + '）', 409)
    }
    const id = nextSlot++
    room.slots.push({ id, kind: 'temporary', title: data.title, start: data.start, end: data.end })
    room.slots.sort((a, b) => a.start - b.start)
    for (const p of follows.values()) {
      if (p.room_id !== room.id || p.end <= data.start || p.start >= data.end) continue
      notices.unshift({
        id: nextNotice++,
        owner: p.owner,
        plan_id: p.id,
        room_id: room.id,
        message:
          room.id + ' 将于 ' + time(data.start) + ' 开始「' + data.title + '」，请查看换室建议。',
      })
    }
    return { id }
  }
  function cancelSlot(id: number) {
    const room = rooms.find((r) => r.slots.some((s) => s.id === id && s.kind === 'temporary'))
    if (!room) unavailable('可撤销的临时安排不存在', 404)
    room.slots = room.slots.filter((s) => s.id !== id)
    const request = requests.find((r) => approvedSlots.get(r.id) === id)
    if (request) request.status = 'cancelled'
    return { id }
  }
  function handle(path: string, method: string, value: unknown) {
    const url = new URL(path, 'https://preview.invalid')
    const [resource, idText, action] = url.pathname.slice(1).split('/')
    const id = Number(idText)
    const body = (value ?? {}) as Record<string, unknown>
    if (resource === 'session') {
      if (method === 'POST') {
        const username = String(body.username)
        const role: Role | null = /^student(?:[1-9]|[12][0-9]|30)?$/.test(username)
          ? 'student'
          : /^(club|admin)2?$/.test(username)
            ? username.startsWith('club')
              ? 'club'
              : 'admin'
            : null
        if (!role || body.password !== 'roomdemo') unavailable('演示账号或密码错误', 401)
        session = { username, role }
      }
      if (method === 'DELETE') {
        session = null
        return { ok: true }
      }
      return session ?? unavailable('请先选择演示身份', 401)
    }
    if (!session) unavailable('请先选择演示身份', 401)
    const { username, role } = session
    const requireRole = (expected: Role) => {
      if (role !== expected) unavailable('当前角色没有此操作权限', 403)
    }
    const plan = follows.get(username)
    if (resource === 'board' && method === 'GET') {
      const start = Number(url.searchParams.get('start') ?? 840),
        end = Number(url.searchParams.get('end') ?? 960)
      bounds(start, end)
      return {
        start,
        end,
        rooms: rooms.map((r) => ({
          ...r,
          available_until: freeUntil(r, start),
          eligible: covers(r, start, end),
        })),
        plans: plan ? [describe(plan, rooms)] : [],
        notifications: notices
          .filter((n) => n.owner === username)
          .map(({ id, room_id, plan_id, message }) => ({ id, room_id, plan_id, message })),
        routes: splitRoutes(rooms, start, end),
      }
    }
    if (resource === 'plans') {
      requireRole('student')
      if (method === 'POST' && !idText) {
        const data = period(body)
        if (!covers(roomFor(data.room_id), data.start, data.end))
          unavailable('该教室不能覆盖完整时段', 409)
        const saved = { ...data, id: plan?.id ?? nextPlan++, owner: username }
        follows.set(username, saved)
        return { id: saved.id }
      }
      if (!plan || plan.id !== id) unavailable('自习计划不存在', 404)
      if (method === 'POST' && action === 'switch') {
        const room = roomFor(String(body.room_id)),
          details = describe(plan, rooms)
        if (!details.alternatives.includes(room.id))
          unavailable('备选安排已变化，请刷新后重试', 409)
        plan.room_id = room.id
        plan.start = details.switch_at!
        return { id }
      }
      if (method === 'DELETE') {
        follows.delete(username)
        for (const n of notices) if (n.plan_id === id) n.plan_id = null
        return { id }
      }
    }
    if (resource === 'occupancies') {
      requireRole('admin')
      if (method === 'POST' && !idText) return book(occupancy(body))
      if (method === 'DELETE') return cancelSlot(id)
    }
    if (resource === 'requests') {
      if (role === 'student') unavailable('请使用借用人或管理员账号', 403)
      if (method === 'GET') return requests.filter((r) => role === 'admin' || r.owner === username)
      if (method === 'POST' && !idText) {
        requireRole('club')
        const row: Booking = {
          ...occupancy(body),
          id: nextRequest++,
          owner: username,
          status: 'pending',
        }
        requests.unshift(row)
        return row
      }
      const row = requests.find((r) => r.id === id)
      if (!row) unavailable('借用申请不存在', 404)
      if (method === 'PATCH') {
        requireRole('club')
        if (row.owner !== username) unavailable('借用申请不存在', 404)
        if (row.status !== 'pending') unavailable('只有待审批申请可改期', 409)
        Object.assign(row, occupancy(body))
        return row
      }
      if (method === 'POST' && action === 'approve') {
        requireRole('admin')
        if (row.status === 'approved') return row
        if (row.status !== 'pending') unavailable('已撤销的申请无法批准', 409)
        approvedSlots.set(row.id, book(row).id)
        row.status = 'approved'
        return row
      }
    }
    return unavailable('演示操作不存在', 404)
  }
  return async (path: string, method: string, body?: unknown) => {
    const response = structuredClone(handle(path, method, body))
    if (method !== 'GET' && path !== '/session' && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('room-preview-change'))
    }
    return response
  }
}
