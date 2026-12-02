export type Role = 'student' | 'admin' | 'club'
export interface Session {
  username: string
  role: Role
}
export interface Slot {
  id: number
  title: string
  start: number
  end: number
  kind: string
}
export interface Room {
  id: string
  floor: number
  opens: number
  closes: number
  available_until: number | null
  eligible: boolean
  slots: Slot[]
}
export interface Plan {
  id: number
  room_id: string
  start: number
  end: number
  status: string
  switch_at: number | null
  alternatives: string[]
}
export interface Notice {
  id: number
  message: string
  room_id: string
  plan_id: number
}
export interface Booking {
  id: number
  room_id: string
  title: string
  start: number
  end: number
  status: 'pending' | 'approved' | 'cancelled'
  owner: string
}
export interface Board {
  start: number
  end: number
  rooms: Room[]
  plans: Plan[]
  notifications: Notice[]
  routes: {
    first: string
    second: string
    switch_at: number
    arrival_at: number
    start: number
    end: number
    walk_minutes: number
  }[]
}
export const time = (mins: number) =>
  [Math.floor(mins / 60), mins % 60].map((n) => String(n).padStart(2, '0')).join(':')
export function minutes(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
type PreviewTransport = (path: string, method: string, body?: unknown) => Promise<unknown>
let previewTransport: PreviewTransport | undefined
export function installPreviewTransport(transport: PreviewTransport) {
  previewTransport = transport
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (previewTransport) return (await previewTransport(path, method, body)) as T
  const response = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    const detail = payload.detail
    const message =
      typeof detail === 'string' ? detail : detail?.message || '请求未完成，请检查输入或稍后重试。'
    const span =
      typeof detail?.start === 'number' && typeof detail.end === 'number'
        ? '（' + time(detail.start) + '–' + time(detail.end) + '）'
        : ''
    throw new ApiError(message + span, response.status)
  }
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}
