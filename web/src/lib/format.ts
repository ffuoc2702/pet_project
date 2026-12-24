const LEVELS = ['Mới chơi', 'Trung bình yếu', 'Trung bình', 'Trung bình khá', 'Khá trở lên'] as const

export const levelOptions = LEVELS.map((label, index) => ({ value: index + 1, label }))

export function formatLevels(min: number, max: number): string {
  if (min === 1 && max === LEVELS.length) return 'Mọi trình độ'
  const low = LEVELS[min - 1] ?? ''
  if (min === max) return low
  return `${low} đến ${(LEVELS[max - 1] ?? '').toLowerCase()}`
}

const money = new Intl.NumberFormat('vi-VN')
const amount = (vnd: number) => (vnd === 0 ? 'miễn phí' : `${money.format(vnd)}đ`)

type Fee = { feeVnd: number; feeFemaleVnd?: number | null; feeType: 'fixed' | 'split' }

export function formatFee({ feeVnd, feeFemaleVnd, feeType }: Fee): string {
  // Phí nữ bằng 0 là miễn phí cho nữ, khác với để trống là như phí chung.
  if (feeFemaleVnd != null && feeFemaleVnd !== feeVnd) {
    const both = `nam ${amount(feeVnd)}, nữ ${amount(feeFemaleVnd)}`
    return feeType === 'split' ? `Chia đều, khoảng ${both}` : `N${both.slice(1)}`
  }
  if (feeVnd === 0) return 'Miễn phí'
  return `${feeType === 'split' ? 'Chia đều, khoảng ' : ''}${amount(feeVnd)}/người`
}

export const genderOptions = [
  { value: 'male', label: 'Nam' },
  { value: 'female', label: 'Nữ' },
] as const

/** Kèo không giới hạn giới tính thì không cần nói gì. */
export const formatGender = (gender: 'any' | 'male' | 'female') =>
  gender === 'any' ? undefined : gender === 'male' ? 'Tìm nam' : 'Tìm nữ'

/**
 * Sân ở Việt Nam nên mọi giờ hiện ra và nhập vào đều theo giờ Việt Nam, kể cả khi máy đặt múi giờ khác.
 * Việt Nam không đổi giờ mùa hè nên độ lệch là hằng số.
 */
const timeZone = 'Asia/Ho_Chi_Minh'
const OFFSET = 7 * 3_600_000
/** Dịch để các hàm `getUTC…` đọc ra ngày giờ Việt Nam. */
const inVietnam = (date: Date) => new Date(date.getTime() + OFFSET)

const time = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone,
})
export const formatTime = (iso: string) => time.format(new Date(iso))

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} phút`
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`
}

/** Dạng ngắn cho cột hẹp: "1g30". */
export function formatShortDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`
  const rest = minutes % 60
  return rest === 0 ? `${minutes / 60} giờ` : `${Math.floor(minutes / 60)}g${String(rest).padStart(2, '0')}`
}

const fullDate = new Intl.DateTimeFormat('vi-VN', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone,
})
/** Có năm, cho ngày đã xa: "24/12/2026". */
export const formatDate = (iso: string) => fullDate.format(new Date(iso))

const dayAndMonth = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: 'numeric',
  month: 'numeric',
  timeZone,
})

export function startOfDay(date: Date, plusDays = 0): Date {
  const local = inVietnam(date)
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + plusDays) - OFFSET,
  )
}

export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const day = startOfDay(date).getTime()
  const label = dayAndMonth.format(date)
  if (day === startOfDay(now).getTime()) return `Hôm nay, ${label}`
  if (day === startOfDay(now, 1).getTime()) return `Ngày mai, ${label}`
  return label
}

/** Dạng ngắn dùng trong câu: "17:00, Thứ Bảy, 26/12". */
export const formatMoment = (iso: string) => `${formatTime(iso)}, ${dayAndMonth.format(new Date(iso))}`

const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${decimal.format(meters / 1000)} km`
}

const relative = new Intl.RelativeTimeFormat('vi-VN', { numeric: 'auto' })

export function formatAgo(iso: string, now = new Date()): string {
  const minutes = Math.round((new Date(iso).getTime() - now.getTime()) / 60_000)
  if (minutes > -1) return 'Vừa xong'
  if (minutes > -60) return relative.format(minutes, 'minute')
  if (minutes > -24 * 60) return relative.format(Math.round(minutes / 60), 'hour')
  if (minutes > -7 * 24 * 60) return relative.format(Math.round(minutes / 60 / 24), 'day')
  return formatMoment(iso)
}

/** Giá trị cho `<input type="date">` và `<input type="time">`. */
export const dateInput = (date: Date) => inVietnam(date).toISOString().slice(0, 10)
export const timeInput = (date: Date) => inVietnam(date).toISOString().slice(11, 16)
/** Ghép lại hai ô nhập thành thời điểm; ô còn trống thì ra `Invalid Date`. */
export const fromInputs = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`)

export type DayFilter = 'today' | 'tomorrow' | 'weekend'

/** Khoảng [from, to) theo giờ Việt Nam. Đang giữa cuối tuần thì lấy phần còn lại. */
export function dayRange(filter: DayFilter, now = new Date()): { from: Date; to: Date } {
  if (filter === 'today') return { from: startOfDay(now), to: startOfDay(now, 1) }
  if (filter === 'tomorrow') return { from: startOfDay(now, 1), to: startOfDay(now, 2) }
  const weekday = inVietnam(now).getUTCDay() // 0 = Chủ nhật
  const toMonday = weekday === 0 ? 1 : 8 - weekday
  return { from: startOfDay(now, Math.max(toMonday - 2, 0)), to: startOfDay(now, toMonday) }
}
