import type { Point } from '@/components/map/geo'
import type { SearchFilters } from '@/features/listings/filters'
import type { components } from '@/lib/api-schema'
import { dateInput, dayRange, startOfDay } from '@/lib/format'
import type { Watch } from './queries'

export type WatchValues = {
  sportCode: string
  /** `any` là mọi thể thức, vì ô chọn không nhận chuỗi rỗng. */
  formatCode: string
  point: Point | null
  placeName: string
  radius: string
  fromDate: string
  toDate: string
  email: boolean
}

const defaultDates = (now: Date) => ({
  fromDate: dateInput(now),
  toDate: dateInput(startOfDay(now, 14)),
})

/** Điền sẵn từ bộ lọc đang dùng ở trang tìm kèo. */
export function valuesFromSearch({ sport, format, area, day }: SearchFilters, now: Date): WatchValues {
  const range = day && dayRange(day, now)
  return {
    sportCode: sport ?? '',
    formatCode: format ?? 'any',
    point: area ? { lat: area.lat, lng: area.lng } : null,
    placeName: area?.name ?? '',
    radius: String(area?.radius ?? 5000),
    ...(range
      ? // Khoảng của bộ lọc không gồm mốc cuối, còn theo dõi gồm trọn ngày cuối.
        { fromDate: dateInput(range.from), toDate: dateInput(startOfDay(range.to, -1)) }
      : defaultDates(now)),
    email: false,
  }
}

/** Theo dõi hết hạn mở ra để đặt lại ngày, nên ngày cũ được thay bằng khoảng mới. */
export const valuesFromWatch = (watch: Watch, now: Date): WatchValues => ({
  sportCode: watch.sportCode,
  formatCode: watch.formatCode ?? 'any',
  point: { lat: watch.latitude, lng: watch.longitude },
  placeName: watch.placeName ?? '',
  radius: String(watch.radius),
  ...(watch.status === 'expired' ? defaultDates(now) : { fromDate: watch.fromDate, toDate: watch.toDate }),
  email: watch.email,
})

export function watchBody(values: WatchValues) {
  if (!values.point) throw new Error('Thiếu điểm trung tâm')
  return {
    sportCode: values.sportCode,
    formatCode: values.formatCode === 'any' ? null : values.formatCode,
    latitude: values.point.lat,
    longitude: values.point.lng,
    placeName: values.placeName.trim() || null,
    radius: Number(values.radius),
    fromDate: values.fromDate,
    toDate: values.toDate,
    email: values.email,
  } satisfies components['schemas']['CreateWatch']
}
