const LEVELS = ['Mới chơi', 'Trung bình', 'Khá trở lên'] as const

export const levelOptions = LEVELS.map((label, index) => ({ value: index + 1, label }))

export function formatLevels(min: number, max: number): string {
  if (min === 1 && max === LEVELS.length) return 'Mọi trình độ'
  const low = LEVELS[min - 1] ?? ''
  if (min === max) return low
  return `${low} đến ${(LEVELS[max - 1] ?? '').toLowerCase()}`
}

const money = new Intl.NumberFormat('vi-VN')
export const formatFee = (vnd: number) => (vnd === 0 ? 'Miễn phí' : `${money.format(vnd)}đ/người`)

const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const formatTime = (iso: string) => time.format(new Date(iso))

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} phút`
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`
}

const dayAndMonth = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' })

export function startOfDay(date: Date, plusDays = 0): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + plusDays)
}

export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const day = startOfDay(date).getTime()
  const label = dayAndMonth.format(date)
  if (day === startOfDay(now).getTime()) return `Hôm nay, ${label}`
  if (day === startOfDay(now, 1).getTime()) return `Ngày mai, ${label}`
  return label
}

export type DayFilter = 'today' | 'tomorrow' | 'weekend'

/** Khoảng [from, to) theo giờ máy người dùng. Đang giữa cuối tuần thì lấy phần còn lại. */
export function dayRange(filter: DayFilter, now = new Date()): { from: Date; to: Date } {
  if (filter === 'today') return { from: startOfDay(now), to: startOfDay(now, 1) }
  if (filter === 'tomorrow') return { from: startOfDay(now, 1), to: startOfDay(now, 2) }
  const weekday = now.getDay() // 0 = Chủ nhật
  const toMonday = weekday === 0 ? 1 : 8 - weekday
  return { from: startOfDay(now, Math.max(toMonday - 2, 0)), to: startOfDay(now, toMonday) }
}
