import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'
import { EAST_SEA, vietnamStyle } from './style'

const source = { source: 'openmaptiles' }
const style = (layers: LayerSpecification[]): StyleSpecification => ({ version: 8, sources: {}, layers })
const place: LayerSpecification = {
  ...source,
  id: 'place',
  type: 'symbol',
  'source-layer': 'place',
  filter: ['==', ['get', 'class'], 'town'],
  layout: { 'text-field': ['concat', ['get', 'name:latin'], '\n', ['get', 'name:nonlatin']] },
}
const boundary: LayerSpecification = {
  ...source,
  id: 'boundary_country',
  type: 'line',
  'source-layer': 'boundary',
}

describe('vietnamStyle', () => {
  it('ưu tiên tên tiếng Việt và ẩn nhãn gốc ở Biển Đông', () => {
    const [layer] = vietnamStyle(style([place]), false).layers
    expect(layer).toMatchObject({
      filter: expect.arrayContaining([place.filter, ['!', ['within', EAST_SEA]]]),
      layout: { 'text-field': ['coalesce', ['get', 'name:vi'], ['get', 'name']] },
    })
  })

  it('bỏ lớp ranh giới tranh chấp và lọc ranh giới trên biển ở lớp còn lại', () => {
    const { layers } = vietnamStyle(style([boundary, { ...boundary, id: 'boundary_disputed' }]), true)
    expect(layers.map((layer) => layer.id)).not.toContain('boundary_disputed')
    expect(JSON.stringify(layers[0])).toContain('"maritime"')
    expect(JSON.stringify(layers[0])).toContain('"disputed"')
  })

  it('ghi tên hai quần đảo của Việt Nam', () => {
    const labels = JSON.stringify(vietnamStyle(style([]), false).sources)
    expect(labels).toContain('Quần đảo Hoàng Sa\\n(Việt Nam)')
    expect(labels).toContain('Quần đảo Trường Sa\\n(Việt Nam)')
  })
})
