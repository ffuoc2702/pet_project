import type { Polygon } from 'geojson'

export type Point = { lat: number; lng: number }

/** Tâm mặc định khi chưa biết người dùng ở đâu. */
export const HO_CHI_MINH_CITY: Point = { lat: 10.7769, lng: 106.7009 }

/** Vùng server nhận tọa độ kèo và tâm tìm kiếm. */
export const inServiceArea = ({ lat, lng }: Point) => lat >= 8 && lat <= 23.5 && lng >= 102 && lng <= 110

const EARTH_RADIUS = 6_371_000
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Khoảng 100 m: đủ để tìm kèo mà không để lộ vị trí chính xác trong đường dẫn chia sẻ. */
export const coarse = ({ lat, lng }: Point): Point => ({
  lat: Math.round(lat * 1000) / 1000,
  lng: Math.round(lng * 1000) / 1000,
})

export function distanceMeters(a: Point, b: Point): number {
  const dLat = radians(b.lat - a.lat)
  const dLng = radians(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h))
}

type Bounds = [west: number, south: number, east: number, north: number]

export function boundsAround({ lat, lng }: Point, radius: number): Bounds {
  const dLat = (radius / EARTH_RADIUS) * (180 / Math.PI)
  const dLng = dLat / Math.cos(radians(lat))
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat]
}

export function boundsOf(points: Point[]): Bounds {
  const lats = points.map((point) => point.lat)
  const lngs = points.map((point) => point.lng)
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)]
}

/** Một vùng đô thị: đi trong vùng này còn hợp lý để chơi một trận. */
const METRO = 40_000

/** Nhóm điểm đông nhất nằm gần nhau, để bản đồ mở ra ở nơi có nhiều kèo thay vì cả nước. */
export function densest<T extends Point>(points: T[]): T[] {
  return points.reduce<T[]>((best, center) => {
    const near = points.filter((point) => distanceMeters(center, point) <= METRO)
    return near.length > best.length ? near : best
  }, [])
}

export function circle(center: Point, radius: number): Polygon {
  const [, , east, north] = boundsAround(center, radius)
  const ring = Array.from({ length: 65 }, (_, step) => {
    const angle = (step / 64) * 2 * Math.PI
    return [
      center.lng + (east - center.lng) * Math.cos(angle),
      center.lat + (north - center.lat) * Math.sin(angle),
    ]
  })
  return { type: 'Polygon', coordinates: [ring] }
}

export const directionsUrl = ({ lat, lng }: Point) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
