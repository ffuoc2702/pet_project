import type { ListingDetail } from '@/lib/api'

export type ActionId =
  | 'login'
  | 'join'
  | 'withdraw'
  | 'report'
  | 'confirm'
  | 'confirmPartial'
  | 'complete'
  | 'createNew'
  | 'edit'
  | 'cancel'

export type Situation = {
  /** Một câu cho biết đang ở đâu trong luồng. */
  note: string
  /** Việc nên làm tiếp, có thể không có. */
  primary?: ActionId
  secondary: ActionId[]
}

export const endOf = (listing: Pick<ListingDetail, 'startsAt' | 'durationMinutes'>) =>
  new Date(new Date(listing.startsAt).getTime() + listing.durationMinutes * 60_000)

/**
 * Ai làm được gì, theo bảng trong docs/design/screens.md. Server vẫn là nơi quyết định; bảng này chỉ để không
 * mời người dùng bấm một nút chắc chắn bị từ chối.
 */
export function situationOf(listing: ListingDetail, signedIn: boolean, now: Date): Situation {
  if (listing.status === 'completed') return { note: 'Trận đã hoàn tất.', secondary: [] }
  if (listing.status === 'cancelled') return { note: 'Kèo đã bị hủy.', secondary: [] }
  if (listing.status === 'expired') {
    return {
      note: 'Kèo hết hạn vì chưa được xác nhận.',
      primary: listing.isHost ? 'createNew' : undefined,
      secondary: [],
    }
  }
  if (new Date(listing.startsAt) <= now) {
    // Chỉ trận đã xác nhận mới còn ở đây; open và matched đã thành expired.
    const finished = endOf(listing) <= now
    return {
      note: finished ? 'Đã chơi xong.' : 'Trận đang diễn ra.',
      primary: listing.isHost && finished ? 'complete' : undefined,
      secondary: [],
    }
  }
  return listing.isHost ? hostSituation(listing) : playerSituation(listing, signedIn, now)
}

function hostSituation({ status, accepted, slots }: ListingDetail): Situation {
  if (status === 'confirmed') {
    return { note: 'Trận đã được xác nhận. Hẹn gặp trên sân.', secondary: ['cancel'] }
  }
  if (status === 'matched' && accepted === slots) {
    return {
      note: 'Đã đủ người. Xác nhận trận để người chơi thấy liên hệ của bạn.',
      primary: 'confirm',
      secondary: ['cancel'],
    }
  }
  if (accepted === 0) {
    if (status === 'matched') return { note: 'Mọi người đã báo không tới được.', secondary: ['cancel'] }
    return { note: 'Đây là kèo của bạn. Chưa có ai được nhận.', secondary: ['edit', 'cancel'] }
  }
  return {
    note:
      status === 'matched'
        ? `Còn ${accepted} người sau khi có người báo không tới.`
        : `Đã nhận ${accepted}/${slots} người. Có thể chờ thêm hoặc chơi với số người hiện có.`,
    primary: 'confirmPartial',
    secondary: ['cancel'],
  }
}

function playerSituation(listing: ListingDetail, signedIn: boolean, now: Date): Situation {
  const { status, myRequest } = listing
  if (listing.lateWithdrawn) return { note: 'Bạn đã báo không tới được.', secondary: [] }
  if (myRequest === 'accepted') {
    if (status === 'confirmed') return { note: 'Trận đã được xác nhận. Bạn có chỗ.', secondary: ['report'] }
    const free = new Date(listing.cutoff) > now
    return {
      note: 'Bạn đã có chỗ. Chờ chủ kèo xác nhận trận.',
      secondary: [free ? 'withdraw' : 'report'],
    }
  }
  if (myRequest === 'pending') return { note: 'Đang chờ chủ kèo duyệt.', secondary: ['withdraw'] }
  if (status === 'confirmed') return { note: 'Trận đã được xác nhận.', secondary: [] }
  if (status === 'matched') return { note: 'Kèo đã đủ người.', secondary: [] }
  const note =
    myRequest === 'rejected'
      ? 'Chủ kèo chưa nhận yêu cầu trước của bạn. Bạn có thể xin lại.'
      : 'Gửi yêu cầu, chủ kèo nhận là bạn có chỗ.'
  return { note, primary: signedIn ? 'join' : 'login', secondary: [] }
}
