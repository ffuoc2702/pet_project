import { describe, expect, it } from 'vitest'
import { valuesFromSearch, valuesFromWatch, watchBody } from './watch-values'

const now = new Date('2026-12-23T09:00:00+07:00')

describe('theo dõi kèo', () => {
  it('lấy bộ lọc đang dùng, ngày cuối tính trọn', () => {
    const area = { lat: 10.777, lng: 106.701, radius: 10_000, name: 'Quận 1' }
    const values = valuesFromSearch({ sport: 'football', format: 'football-5', day: 'tomorrow', area }, now)
    expect(watchBody(values)).toEqual({
      sportCode: 'football',
      formatCode: 'football-5',
      latitude: 10.777,
      longitude: 106.701,
      placeName: 'Quận 1',
      radius: 10_000,
      fromDate: '2026-12-24',
      toDate: '2026-12-24',
      email: false,
    })
  })

  it('không chọn thể thức thì gửi null, không chọn ngày thì theo dõi hai tuần', () => {
    const values = valuesFromSearch({ area: { lat: 1, lng: 2, radius: 5000 } }, now)
    expect(watchBody(values)).toMatchObject({
      formatCode: null,
      placeName: null,
      fromDate: '2026-12-23',
      toDate: '2027-01-06',
    })
  })

  it('hết hạn thì mở ra với khoảng ngày mới', () => {
    const watch = {
      id: 'w',
      sportCode: 'football',
      sportName: 'Bóng đá',
      latitude: 1,
      longitude: 2,
      radius: 3000,
      fromDate: '2026-11-01',
      toDate: '2026-11-10',
      email: true,
    }
    expect(valuesFromWatch({ ...watch, status: 'expired' }, now).toDate).toBe('2027-01-06')
    expect(valuesFromWatch({ ...watch, status: 'paused' }, now).toDate).toBe('2026-11-10')
  })
})
