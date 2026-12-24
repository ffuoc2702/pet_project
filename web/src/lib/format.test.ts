import { describe, expect, it } from 'vitest'
import {
  dateInput,
  dayRange,
  formatAgo,
  formatDay,
  formatDistance,
  formatDuration,
  formatFee,
  formatLevels,
  formatMoment,
  formatTime,
  fromInputs,
  timeInput,
} from './format'

/** Giờ Việt Nam; test phải đúng ở mọi múi giờ của máy. */
const vn = (text: string) => new Date(`${text}:00+07:00`)

describe('dayRange', () => {
  it.each([
    ['giữa tuần', vn('2026-12-23T09:00'), '2026-12-26'],
    ['thứ Bảy', vn('2026-12-26T09:00'), '2026-12-26'],
    ['Chủ nhật', vn('2026-12-27T00:30'), '2026-12-27'],
  ])('cuối tuần tính từ %s', (_, now, from) => {
    const range = dayRange('weekend', now)
    expect([dateInput(range.from), dateInput(range.to)]).toEqual([from, '2026-12-28'])
    expect(timeInput(range.to)).toBe('00:00')
  })

  it('ngày mai qua được cuối năm', () => {
    expect(dateInput(dayRange('tomorrow', vn('2026-12-31T23:00')).from)).toBe('2027-01-01')
  })
})

describe('định dạng', () => {
  it('trình độ', () => {
    expect(formatLevels(1, 5)).toBe('Mọi trình độ')
    expect(formatLevels(3, 3)).toBe('Trung bình')
    expect(formatLevels(2, 4)).toBe('Trung bình yếu đến trung bình khá')
  })
  it('chi phí và thời lượng', () => {
    const fee = (feeVnd: number, feeFemaleVnd?: number, feeType: 'fixed' | 'split' = 'fixed') =>
      formatFee({ feeVnd, feeFemaleVnd, feeType })
    expect(fee(0)).toBe('Miễn phí')
    expect(fee(80000)).toBe('80.000đ/người')
    expect(fee(80000, 80000)).toBe('80.000đ/người')
    expect(fee(80000, undefined, 'split')).toBe('Chia đều, khoảng 80.000đ/người')
    expect(fee(80000, 60000)).toBe('Nam 80.000đ, nữ 60.000đ')
    expect(fee(80000, 0)).toBe('Nam 80.000đ, nữ miễn phí')
    expect([45, 60, 90].map(formatDuration)).toEqual(['45 phút', '1 giờ', '1 giờ 30 phút'])
  })
  it('giờ luôn theo Việt Nam, không theo máy', () => {
    expect(formatTime('2026-12-26T12:00:00Z')).toBe('19:00')
    expect(formatMoment('2026-12-26T17:30:00Z')).toMatch(/^00:30, Chủ Nhật, 27\/12$/i)
    expect(fromInputs('2026-12-26', '19:00').toISOString()).toBe('2026-12-26T12:00:00.000Z')
  })
  it('khoảng cách', () => {
    expect([850, 1000, 2345].map(formatDistance)).toEqual(['850 m', '1 km', '2,3 km'])
  })
  it('thời gian đã qua', () => {
    const now = vn('2026-12-24T22:00')
    const ago = (minutes: number) => formatAgo(new Date(now.getTime() - minutes * 60_000).toISOString(), now)
    expect([0, 5, 120].map(ago)).toEqual(['Vừa xong', '5 phút trước', '2 giờ trước'])
  })
  it('ngày gần gọi bằng tên quen thuộc', () => {
    const now = vn('2026-12-24T22:00')
    expect(formatDay(vn('2026-12-25T01:00').toISOString(), now)).toMatch(/^Ngày mai, /)
  })
})
