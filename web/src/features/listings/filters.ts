import { useSearchParams } from 'react-router'
import { coarse, type Point } from '@/components/map/geo'
import type { DayFilter } from '@/lib/format'

export const RADII = [1000, 3000, 5000, 10_000, 20_000, 50_000]
const DEFAULT_RADIUS = 5000

export const days: { value: DayFilter; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'tomorrow', label: 'Ngày mai' },
  { value: 'weekend', label: 'Cuối tuần' },
]

export type Area = Point & { radius: number; /** Tên để hiện, không gửi lên server. */ name?: string }

export type SearchFilters = {
  q?: string
  sport?: string
  format?: string
  day?: DayFilter
  level?: number
  gender?: 'male' | 'female'
  area?: Area
}

const closestRadius = (radius: number) =>
  RADII.reduce((best, option) => (Math.abs(option - radius) < Math.abs(best - radius) ? option : best))

function readArea(params: URLSearchParams): Area | undefined {
  const lat = Number.parseFloat(params.get('lat') ?? '')
  const lng = Number.parseFloat(params.get('lng') ?? '')
  if (Number.isNaN(lat) || Number.isNaN(lng)) return undefined
  const radius = closestRadius(Number(params.get('radius')) || DEFAULT_RADIUS)
  return { ...coarse({ lat, lng }), radius, name: params.get('place') ?? undefined }
}

/** Bộ lọc nằm trên URL: chia sẻ được, và nút Back hoạt động đúng. Giá trị lạ thì bỏ qua. */
export function readFilters(params: URLSearchParams): SearchFilters {
  const level = Number(params.get('level'))
  const gender = params.get('gender')
  return {
    q: params.get('q') ?? undefined,
    sport: params.get('sport') ?? undefined,
    format: params.get('format') ?? undefined,
    day: days.find((day) => day.value === params.get('day'))?.value,
    level: Number.isInteger(level) && level >= 1 && level <= 5 ? level : undefined,
    gender: gender === 'male' || gender === 'female' ? gender : undefined,
    area: readArea(params),
  }
}

export type FilterChange = Partial<
  Record<'q' | 'sport' | 'format' | 'day' | 'level' | 'gender', string | number>
>

/** Thể thức thuộc về một môn, nên đổi môn thì bỏ thể thức cũ. */
export function applyChange(params: URLSearchParams, change: FilterChange): URLSearchParams {
  const next = new URLSearchParams(params)
  next.delete('page')
  if ('sport' in change) next.delete('format')
  for (const [name, value] of Object.entries(change)) {
    if (value) next.set(name, String(value))
    else next.delete(name)
  }
  return next
}

/** Vị trí luôn được làm tròn khoảng 100 m trước khi lên URL, để đường dẫn chia sẻ không lộ chỗ ở. */
export function applyArea(params: URLSearchParams, area: Omit<Area, 'radius'> & { radius?: number }) {
  const next = new URLSearchParams(params)
  const { lat, lng } = coarse(area)
  next.delete('page')
  next.set('lat', String(lat))
  next.set('lng', String(lng))
  next.set('radius', String(closestRadius(area.radius ?? (Number(params.get('radius')) || DEFAULT_RADIUS))))
  if (area.name) next.set('place', area.name)
  else next.delete('place')
  return next
}

function clearArea(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const name of ['page', 'lat', 'lng', 'radius', 'place']) next.delete(name)
  return next
}

export function useFilters() {
  const [params, setParams] = useSearchParams()
  const update = (next: (current: URLSearchParams) => URLSearchParams) =>
    setParams(next, { preventScrollReset: true })
  const filters = readFilters(params)
  return {
    filters,
    page: Math.max(Math.trunc(Number(params.get('page'))) || 1, 1),
    mapOpen: params.get('view') === 'map',
    activeCount: Object.values(filters).filter((value) => value !== undefined).length,
    change: (change: FilterChange) => update((current) => applyChange(current, change)),
    searchNear: (area: Parameters<typeof applyArea>[1], change: FilterChange = {}) =>
      update((current) => applyArea(applyChange(current, change), area)),
    clearArea: () => update(clearArea),
    showMap: (open: boolean) =>
      update((current) => {
        const next = new URLSearchParams(current)
        if (open) next.set('view', 'map')
        else next.delete('view')
        return next
      }),
    reset: () => update((current) => new URLSearchParams(current.has('view') ? { view: 'map' } : {})),
    /** Mở form theo dõi với đúng bộ lọc đang dùng; khách đăng nhập xong vẫn quay lại đây. */
    watchLink: () => {
      const next = new URLSearchParams(params)
      for (const name of ['page', 'view']) next.delete(name)
      next.set('new', '1')
      return `/watches?${next}`
    },
    pageLink: (page: number) => {
      const next = new URLSearchParams(params)
      next.set('page', String(page))
      return `?${next}`
    },
  }
}
