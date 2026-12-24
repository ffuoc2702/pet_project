import type { Listing } from '@/lib/api'
import { formatFee, formatGender, formatLevels, formatMoment } from '@/lib/format'

/** Nội dung dán vào nhóm chat. Không có liên hệ, ghi chú hay tên người chơi. */
export function shareText(listing: Listing): string {
  const facts = [
    formatLevels(listing.levelMin, listing.levelMax),
    formatGender(listing.gender),
    listing.status === 'open' ? `còn ${listing.slots - listing.accepted} chỗ` : undefined,
    formatFee(listing),
  ]
  return [
    `${listing.sportName} ${listing.formatName.toLowerCase()}: ${listing.title}`,
    formatMoment(listing.startsAt),
    `${listing.venueName}, ${listing.district}, ${listing.city}`,
    facts.filter(Boolean).join(' · '),
  ].join('\n')
}
