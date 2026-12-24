import { describe, expect, it } from 'vitest'
import { applyArea, applyChange, readFilters } from './filters'

const params = (text: string) => new URLSearchParams(text)

describe('bộ lọc trên URL', () => {
  it('đọc lại đúng những gì đã ghi, tọa độ được làm tròn', () => {
    const next = applyArea(params('sport=tennis&page=3'), {
      lat: 10.77693214,
      lng: 106.70098765,
      name: 'Tao Đàn',
    })
    expect(next.toString()).toBe('sport=tennis&lat=10.777&lng=106.701&radius=5000&place=Tao+%C4%90%C3%A0n')
    expect(readFilters(next).area).toEqual({ lat: 10.777, lng: 106.701, radius: 5000, name: 'Tao Đàn' })
  })

  it('đổi tâm thì giữ bán kính đang chọn', () => {
    expect(applyArea(params('radius=20000'), { lat: 21, lng: 105 }).get('radius')).toBe('20000')
  })

  it('đổi môn thì bỏ thể thức cũ và về trang đầu', () => {
    const next = applyChange(params('sport=football&format=football-5&page=2&day=today'), { sport: 'tennis' })
    expect(next.toString()).toBe('sport=tennis&day=today')
  })

  it('bỏ qua giá trị lạ', () => {
    expect(readFilters(params('day=hom-qua&level=9&lat=abc&lng=106'))).toEqual({})
  })
})
