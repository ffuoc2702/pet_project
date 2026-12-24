import { useEffect } from 'react'
import type { GeoJSONSource } from './maplibre'
import { boundsAround, boundsOf, circle, type Point } from './geo'
import { useMap } from './map-view'

const RADIUS = 'search-radius'

/** Vòng bán kính đang tìm. Màu lấy từ token để khớp hai chế độ sáng, tối. */
export function RadiusCircle({ center, radius }: { center: Point; radius: number }) {
  const { map, styleLoads } = useMap()
  const { lat, lng } = center

  useEffect(() => {
    if (styleLoads === 0) return
    const data = circle({ lat, lng }, radius)
    const source = map.getSource<GeoJSONSource>(RADIUS)
    if (source) {
      source.setData(data)
      return
    }
    const color = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()
    map.addSource(RADIUS, { type: 'geojson', data })
    map.addLayer({
      id: `${RADIUS}-fill`,
      type: 'fill',
      source: RADIUS,
      paint: { 'fill-color': color, 'fill-opacity': 0.08 },
    })
    map.addLayer({
      id: `${RADIUS}-line`,
      type: 'line',
      source: RADIUS,
      paint: { 'line-color': color, 'line-width': 2, 'line-dasharray': [3, 2] },
    })
  }, [map, styleLoads, lat, lng, radius])

  useEffect(
    () => () => {
      if (!map.getStyle()?.sources[RADIUS]) return
      map.removeLayer(`${RADIUS}-line`)
      map.removeLayer(`${RADIUS}-fill`)
      map.removeSource(RADIUS)
    },
    [map],
  )
  return null
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Đưa khung nhìn tới vùng tìm, hoặc ôm hết các ghim. Người dùng kéo bản đồ thì giữ nguyên cho tới khi đổi vùng. */
export function FitView({ points, center, radius }: { points: Point[]; center?: Point; radius?: number }) {
  const { map } = useMap()
  const target =
    center && radius ? boundsAround(center, radius) : points.length > 0 ? boundsOf(points) : undefined
  const key = target?.join()

  useEffect(() => {
    if (!key) return
    const [west = 0, south = 0, east = 0, north = 0] = key.split(',').map(Number)
    map.fitBounds([west, south, east, north], { padding: 48, maxZoom: 13, animate: !calm() })
  }, [map, key])
  return null
}

/** Giữ một điểm trong tầm mắt, ví dụ khi chọn địa điểm từ ô tìm kiếm. */
export function PanTo({ point, zoom }: { point: Point | undefined; zoom: number }) {
  const { map } = useMap()
  const { lat, lng } = point ?? {}
  useEffect(() => {
    if (lat === undefined || lng === undefined) return
    if (map.getZoom() >= zoom - 2 && map.getBounds().contains([lng, lat])) return
    map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), zoom), animate: !calm() })
  }, [map, lat, lng, zoom])
  return null
}
