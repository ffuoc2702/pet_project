import { expect, it } from 'vitest'
import { densest } from './geo'

it('mở bản đồ ở nơi có nhiều kèo nhất', () => {
  const hanoi = { lat: 21.03, lng: 105.85 }
  const district1 = { lat: 10.77, lng: 106.69 }
  const district7 = { lat: 10.73, lng: 106.72 }
  expect(densest([hanoi, district1, district7])).toEqual([district1, district7])
  expect(densest([])).toEqual([])
})
