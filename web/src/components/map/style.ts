import type {
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
  SymbolLayerSpecification,
} from 'maplibre-gl'
import type { Polygon } from 'geojson'

/**
 * Vùng quanh Việt Nam và Biển Đông; người dùng không kéo ra ngoài được. Cao hơn lãnh thổ một chút để màn hình
 * dọc của điện thoại thu nhỏ được tới mức thấy cả nước cùng hai quần đảo.
 */
export const VIETNAM_BOUNDS: [west: number, south: number, east: number, north: number] = [99, 1, 120.5, 27]
/** Khung khi xem cả nước: đủ hai đầu đất nước và trọn nhãn hai quần đảo. */
export const VIETNAM_VIEW: typeof VIETNAM_BOUNDS = [102, 7, 117.8, 23.4]
export const MIN_ZOOM = 4
export const MAX_ZOOM = 18

/**
 * Vùng biển quanh Hoàng Sa và Trường Sa. Dữ liệu gốc ghi tên nước ngoài tại đây nên mọi nhãn nằm trong vùng
 * đều bị ẩn. Đường bao chừa các đảo gần bờ (Lý Sơn, Phú Quý, Côn Đảo) và bờ các nước lân cận.
 */
export const EAST_SEA: Polygon = {
  type: 'Polygon',
  coordinates: [
    [
      [109.7, 17.9],
      [111.3, 18.6],
      [113.5, 20.8],
      [118.9, 21.5],
      [119.3, 16.5],
      [119, 12.6],
      [118.3, 10.7],
      [117, 8.9],
      [116, 7.2],
      [114, 5.6],
      [111.5, 3.6],
      [109.8, 5.5],
      [109.4, 8],
      [109.6, 10],
      [110.1, 12],
      [109.9, 14],
      [109.6, 16],
      [109.7, 17.9],
    ],
  ],
}

const SEA_LABELS = 'east-sea-labels'
const ISLAND_LABELS = 'island-labels'
const ARCHIPELAGO_LABELS = 'archipelago-labels'
/** Từ mức phóng này nhãn quần đảo có thể nằm ngoài khung nhìn, nên ghi thêm tên từng đảo. */
const ISLAND_ZOOM = 8

const labels: [name: string, kind: 'archipelago' | 'sea' | 'island', lng: number, lat: number][] = [
  ['Quần đảo Hoàng Sa\n(Việt Nam)', 'archipelago', 112, 16.5],
  ['Quần đảo Trường Sa\n(Việt Nam)', 'archipelago', 113.8, 9.8],
  ['Biển Đông', 'sea', 112.6, 13.4],
  ['Đảo Hoàng Sa\n(Việt Nam)', 'island', 111.61, 16.53],
  ['Đảo Phú Lâm\n(Việt Nam)', 'island', 112.33, 16.83],
  ['Đảo Linh Côn\n(Việt Nam)', 'island', 112.73, 16.67],
  ['Đảo Tri Tôn\n(Việt Nam)', 'island', 111.2, 15.78],
  ['Đảo Trường Sa\n(Việt Nam)', 'island', 111.92, 8.645],
  ['Đảo Song Tử Tây\n(Việt Nam)', 'island', 114.33, 11.43],
  ['Đảo Nam Yết\n(Việt Nam)', 'island', 114.36, 10.18],
  ['Đảo Ba Bình\n(Việt Nam)', 'island', 114.365, 10.377],
  ['Đảo Sinh Tồn\n(Việt Nam)', 'island', 114.33, 9.885],
  ['Đảo Phan Vinh\n(Việt Nam)', 'island', 113.69, 8.97],
  ['Đảo An Bang\n(Việt Nam)', 'island', 112.92, 7.89],
]

const area = (name: string, ring: [lng: number, lat: number][]) => ({
  type: 'Feature' as const,
  properties: { name },
  geometry: { type: 'Polygon' as const, coordinates: [ring] },
})

/** Vùng hai quần đảo: mỗi ô bản đồ tự đặt một nhãn, nên phóng gần tới đâu cũng thấy tên. */
const archipelagos = {
  type: 'FeatureCollection' as const,
  features: [
    area('Quần đảo Hoàng Sa\n(Việt Nam)', [
      [111, 15.5],
      [113.2, 15.5],
      [113.2, 17.3],
      [111, 17.3],
      [111, 15.5],
    ]),
    area('Quần đảo Trường Sa\n(Việt Nam)', [
      [111.4, 6.8],
      [114.5, 6.8],
      [116.8, 9.5],
      [117.5, 11.8],
      [113.5, 12],
      [111.4, 9.5],
      [111.4, 6.8],
    ]),
  ],
}

const seaLabels = {
  type: 'FeatureCollection' as const,
  features: labels.map(([name, kind, lng, lat]) => ({
    type: 'Feature' as const,
    properties: { name, kind },
    geometry: { type: 'Point' as const, coordinates: [lng, lat] },
  })),
}

const all = (...conditions: unknown[]) => ['all', ...conditions] as FilterSpecification
const labelText = ['coalesce', ['get', 'name:vi'], ['get', 'name']]
/** Tên ở nước láng giềng chưa có bản tiếng Việt thì bỏ, thay vì hiện chữ Hán, Khmer hay Thái. */
const readable = ['any', ['has', 'name:vi'], ['!', ['has', 'name:nonlatin']]]

/** Bản đồ hiện cho người Việt: tên tiếng Việt, chủ quyền biển đảo đúng, không có đường ranh giới tranh chấp. */
export function vietnamStyle(style: StyleSpecification, dark: boolean): StyleSpecification {
  const text = dark
    ? { 'text-color': '#c9d2f7', 'text-halo-color': '#0c1230' }
    : { 'text-color': '#14204a', 'text-halo-color': '#ffffff' }
  const label = {
    type: 'symbol',
    source: SEA_LABELS,
    paint: { ...text, 'text-halo-width': 1.2 },
  } as const
  const layout: NonNullable<SymbolLayerSpecification['layout']> = {
    'text-field': ['get', 'name'],
    'text-max-width': 12,
  }
  return {
    ...style,
    sources: {
      ...style.sources,
      [SEA_LABELS]: { type: 'geojson', data: seaLabels },
      [ARCHIPELAGO_LABELS]: { type: 'geojson', data: archipelagos },
    },
    layers: [
      ...style.layers
        .filter((layer) => layer.id !== 'boundary_disputed')
        .map((layer) => (dark ? nightPaint(correctLayer(layer)) : correctLayer(layer))),
      {
        ...label,
        id: SEA_LABELS,
        maxzoom: ISLAND_ZOOM,
        filter: ['!=', ['get', 'kind'], 'island'],
        layout: {
          ...layout,
          'text-font': [
            'match',
            ['get', 'kind'],
            'sea',
            ['literal', ['Noto Sans Italic']],
            ['literal', ['Noto Sans Bold']],
          ],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 8, 15],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
      },
      {
        ...label,
        id: ISLAND_LABELS,
        minzoom: ISLAND_ZOOM,
        filter: ['==', ['get', 'kind'], 'island'],
        layout: { ...layout, 'text-font': ['Noto Sans Bold'], 'text-size': 13 },
      },
      {
        ...label,
        id: ARCHIPELAGO_LABELS,
        source: ARCHIPELAGO_LABELS,
        minzoom: ISLAND_ZOOM,
        layout: { ...layout, 'text-font': ['Noto Sans Bold'], 'text-size': 15 },
      },
    ],
  }
}

function correctLayer(layer: LayerSpecification): LayerSpecification {
  if (layer.type === 'line' && layer['source-layer'] === 'boundary') {
    return {
      ...layer,
      filter: all(
        layer.filter ?? true,
        ['!=', ['get', 'maritime'], 1],
        ['!=', ['get', 'disputed'], 1],
        ['!', ['has', 'claimed_by']],
        ['!', ['within', EAST_SEA]],
      ),
    }
  }
  if (layer.type !== 'symbol') return layer
  const outsideSea = ['!', ['within', EAST_SEA]]
  if (!JSON.stringify(layer.layout?.['text-field'] ?? '').includes('name')) {
    return { ...layer, filter: all(layer.filter ?? true, outsideSea) }
  }
  return {
    ...layer,
    filter: all(layer.filter ?? true, outsideSea, readable),
    layout: { ...layer.layout, 'text-field': labelText as never },
  }
}

/** Bản tối gốc gần như đen và chữ quá mờ; đổi sang nền chàm cùng tông với giao diện tối. */
const NIGHT: [id: RegExp, color: string][] = [
  [/^background$/, '#1a2350'],
  [/^(water|waterway)$/, '#0b1130'],
  [/^(landcover_wood|landuse_park)$/, '#1c2f52'],
  [/^landuse_residential$/, '#202a5c'],
  [/^building$/, '#26316a'],
  [/^road_(area_)?pier$/, '#1a2350'],
  [/^highway_(path|minor)$/, '#2f3b78'],
  [/^highway_(major|motorway)_casing$/, '#131a40'],
  [/^highway_(major|motorway)_(inner|subtle)$/, '#43519a'],
  [/^railway/, '#2f3b78'],
  [/^boundary_/, '#6e7cc0'],
]

function nightPaint(layer: LayerSpecification): LayerSpecification {
  if (layer.type === 'symbol') {
    return {
      ...layer,
      paint: { ...layer.paint, 'text-color': '#b9c4f0', 'text-halo-color': '#0c1230', 'text-halo-width': 1 },
    }
  }
  const color = NIGHT.find(([id]) => id.test(layer.id))?.[1]
  if (!color) return layer
  if (layer.type === 'background') return { ...layer, paint: { ...layer.paint, 'background-color': color } }
  if (layer.type === 'line') return { ...layer, paint: { ...layer.paint, 'line-color': color } }
  if (layer.type !== 'fill') return layer
  return { ...layer, paint: { 'fill-color': color } }
}
