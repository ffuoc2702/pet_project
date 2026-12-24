import { describe, expect, it } from 'vitest'
import { dayRange, formatDay, formatDuration, formatFee, formatLevels } from './format'

const iso = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')

describe('dayRange', () => {
  it.each([
    ['giữa tuần', new Date(2026, 11, 23, 9), '2026-12-26'],
    ['thứ Bảy', new Date(2026, 11, 26, 9), '2026-12-26'],
    ['Chủ nhật', new Date(2026, 11, 27, 9), '2026-12-27'],
  ])('cuối tuần tính từ %s', (_, now, from) => {
    const range = dayRange('weekend', now)
    expect([iso(range.from), iso(range.to)]).toEqual([from, '2026-12-28'])
  })

  it('ngày mai qua được cuối năm', () => {
    expect(iso(dayRange('tomorrow', new Date(2026, 11, 31, 23)).from)).toBe('2027-1-1')
  })
})

describe('định dạng', () => {
  it('trình độ', () => {
    expect(formatLevels(1, 3)).toBe('Mọi trình độ')
    expect(formatLevels(2, 2)).toBe('Trung bình')
    expect(formatLevels(1, 2)).toBe('Mới chơi đến trung bình')
  })
  it('chi phí và thời lượng', () => {
    expect(formatFee(0)).toBe('Miễn phí')
    expect(formatFee(60000)).toBe('60.000đ/người')
    expect([45, 60, 90].map(formatDuration)).toEqual(['45 phút', '1 giờ', '1 giờ 30 phút'])
  })
  it('ngày gần gọi bằng tên quen thuộc', () => {
    const now = new Date(2026, 11, 24, 22)
    expect(formatDay(new Date(2026, 11, 25, 1).toISOString(), now)).toMatch(/^Ngày mai, /)
  })
})
