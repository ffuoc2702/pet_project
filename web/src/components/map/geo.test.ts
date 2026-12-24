import { describe, expect, it } from 'vitest'
import { boundsAround, circle, coarse, distanceMeters } from './geo'

const center = { lat: 10.7769, lng: 106.7009 }

describe('vị trí', () => {
  it('làm tròn không lệch quá 100 m', () => {
    const exact = { lat: 10.77693214, lng: 106.70098765 }
    expect(coarse(exact)).toEqual({ lat: 10.777, lng: 106.701 })
    expect(distanceMeters(exact, coarse(exact))).toBeLessThan(100)
  })

  it('vòng tròn và khung nhìn đúng bán kính', () => {
    for (const [lng = 0, lat = 0] of circle(center, 5000).coordinates[0] ?? []) {
      expect(Math.abs(distanceMeters(center, { lat, lng }) - 5000)).toBeLessThan(50)
    }
    const [west, , east] = boundsAround(center, 5000)
    expect(distanceMeters({ ...center, lng: west }, { ...center, lng: east })).toBeCloseTo(10_000, -2)
  })
})
