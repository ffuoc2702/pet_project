import { describe, expect, it } from 'vitest'
import type { ListingDetail } from '@/lib/api'
import { situationOf } from './actions'

const now = new Date('2026-12-24T10:00:00Z')
const base: ListingDetail = {
  id: 'l',
  hostId: 'h',
  hostName: 'An',
  sportCode: 'football',
  sportName: 'Bóng đá',
  formatCode: 'football-5',
  formatName: 'Sân 5',
  sideSize: 5,
  title: 'Thiếu người',
  venueName: 'Tao Đàn',
  district: 'Quận 1',
  city: 'TP. Hồ Chí Minh',
  latitude: 10.77,
  longitude: 106.69,
  startsAt: '2026-12-24T14:00:00Z',
  cutoff: '2026-12-24T12:00:00Z',
  durationMinutes: 90,
  levelMin: 1,
  levelMax: 5,
  slots: 3,
  accepted: 0,
  feeVnd: 0,
  feeType: 'fixed',
  gender: 'any',
  courtBooked: false,
  status: 'open',
  isHost: false,
  lateWithdrawn: false,
}
const at = (time: string) => new Date(`2026-12-24T${time}:00Z`)
const actions = (change: Partial<ListingDetail>, when = now, signedIn = true) => {
  const { primary, secondary } = situationOf({ ...base, ...change }, signedIn, when)
  return [primary, ...secondary]
}

describe('nút theo vai trò', () => {
  it('khách được mời đăng nhập, người đã đăng nhập được xin vào', () => {
    expect(actions({}, now, false)).toEqual(['login'])
    expect(actions({})).toEqual(['join'])
  })

  it('bị từ chối hoặc đã rút thì xin lại được, báo không tới thì không', () => {
    expect(actions({ myRequest: 'rejected' })).toEqual(['join'])
    expect(actions({ myRequest: 'withdrawn' })).toEqual(['join'])
    expect(actions({ myRequest: 'withdrawn', lateWithdrawn: true, status: 'matched' })).toEqual([undefined])
  })

  it('người đã có chỗ: rút trước hạn, sau hạn hoặc sau xác nhận phải báo lý do', () => {
    const mine = { myRequest: 'accepted', status: 'matched', accepted: 3 } as const
    expect(actions(mine)).toEqual([undefined, 'withdraw'])
    expect(actions(mine, at('12:00'))).toEqual([undefined, 'report'])
    expect(actions({ ...mine, status: 'confirmed' })).toEqual([undefined, 'report'])
  })

  it('chủ kèo: sửa khi chưa nhận ai, xác nhận với số người hiện có khi còn thiếu', () => {
    expect(actions({ isHost: true })).toEqual([undefined, 'edit', 'cancel'])
    expect(actions({ isHost: true, accepted: 2 })).toEqual(['confirmPartial', 'cancel'])
    expect(actions({ isHost: true, accepted: 3, status: 'matched' })).toEqual(['confirm', 'cancel'])
    expect(actions({ isHost: true, accepted: 2, status: 'matched' })).toEqual(['confirmPartial', 'cancel'])
  })

  it('hoàn tất chỉ từ giờ kết thúc; trong trận không hủy hay báo vắng được', () => {
    const confirmed = { status: 'confirmed', accepted: 3 } as const
    expect(actions({ ...confirmed, isHost: true }, at('15:29'))).toEqual([undefined])
    expect(actions({ ...confirmed, isHost: true }, at('15:30'))).toEqual(['complete'])
    expect(actions({ ...confirmed, myRequest: 'accepted' }, at('14:00'))).toEqual([undefined])
  })
})
