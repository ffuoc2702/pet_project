import { expect, it } from 'vitest'
import { clusterIndex, groupsAt } from './clusters'
import { MAX_ZOOM } from './style'

const places = [
  { id: 'tao-dan', lat: 10.7745, lng: 106.6925 },
  { id: 'phu-tho', lat: 10.7675, lng: 106.6585 },
  { id: 'phu-tho-toi', lat: 10.7675, lng: 106.6585 },
  { id: 'ha-noi', lat: 21.0285, lng: 105.8542 },
]
const idsAt = (zoom: number) =>
  groupsAt(clusterIndex(places), zoom)
    .map((group) => group.ids.toSorted().join('+'))
    .toSorted()

it('gom kèo gần nhau khi nhìn xa', () => {
  expect(idsAt(6)).toEqual(['ha-noi', 'phu-tho+phu-tho-toi+tao-dan'])
})

it('phóng hết cỡ thì tách ra, trừ các kèo cùng một sân', () => {
  expect(idsAt(MAX_ZOOM)).toEqual(['ha-noi', 'phu-tho+phu-tho-toi', 'tao-dan'])
})
