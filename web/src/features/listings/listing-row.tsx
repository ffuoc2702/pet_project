import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Slots } from '@/components/jersey'
import { Skeleton } from '@/components/ui/skeleton'
import type { Listing } from '@/lib/api'
import {
  formatDay,
  formatDistance,
  formatShortDuration,
  formatFee,
  formatGender,
  formatLevels,
  formatTime,
} from '@/lib/format'

export type RowData = Pick<
  Listing,
  | 'sportName'
  | 'formatName'
  | 'title'
  | 'venueName'
  | 'district'
  | 'city'
  | 'distanceMeters'
  | 'startsAt'
  | 'durationMinutes'
  | 'levelMin'
  | 'levelMax'
  | 'gender'
  | 'slots'
  | 'accepted'
  | 'feeVnd'
  | 'feeFemaleVnd'
  | 'feeType'
  | 'status'
>

type ContentProps = {
  badge?: ReactNode
  /** Danh sách không gom theo ngày thì từng hàng phải ghi rõ ngày. */
  showDay?: boolean
  /** Mỗi phần một dòng, để các kèo cạnh nhau trong khung vuốt ngang cao bằng nhau. */
  compact?: boolean
}

type RowProps = ContentProps & {
  listing: Listing
  highlighted?: boolean
  onHighlight?: (on: boolean) => void
}

/** Đọc theo thứ tự người chơi quyết định: mấy giờ, ở đâu, còn chỗ không. */
export function ListingRow({ listing, highlighted, onHighlight, ...content }: RowProps) {
  return (
    <li>
      <Link
        to={`/listings/${listing.id}`}
        onMouseEnter={() => onHighlight?.(true)}
        onMouseLeave={() => onHighlight?.(false)}
        onFocus={() => onHighlight?.(true)}
        onBlur={() => onHighlight?.(false)}
        className={cn(
          'block rounded-lg px-3 py-5 transition-colors outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring sm:px-4',
          highlighted && 'bg-secondary',
        )}
      >
        <RowContent listing={listing} {...content} />
      </Link>
    </li>
  )
}

const ended = (status: Listing['status']) => ['completed', 'cancelled', 'expired'].includes(status)

/** Kèo đã xác nhận hoặc đã đóng không còn mời ai vào chỗ trống. */
export const isClosed = (status: Listing['status']) => status !== 'open' && status !== 'matched'

export function RowContent({ listing, badge, showDay, compact }: ContentProps & { listing: RowData }) {
  const oneLine = compact && 'truncate'
  const facts = [
    `${listing.sportName} ${listing.formatName.toLowerCase()}`,
    formatLevels(listing.levelMin, listing.levelMax),
    formatGender(listing.gender),
    formatFee(listing),
  ].filter(Boolean)
  return (
    // Bố cục theo bề rộng của khung chứa, vì hàng này còn nằm trong khung xem trước hẹp.
    <div className="@container">
      {showDay && (
        <p className="mb-2 text-sm font-semibold first-letter:uppercase">{formatDay(listing.startsAt)}</p>
      )}
      <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-4 gap-y-3 @xl:grid-cols-[6.5rem_minmax(0,1fr)_auto] @xl:gap-x-6">
        <div>
          <p
            className={cn(
              'display text-3xl tabular-nums @xl:text-4xl',
              ended(listing.status) ? 'text-muted-foreground' : 'text-field-title',
            )}
          >
            {formatTime(listing.startsAt)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{formatShortDuration(listing.durationMinutes)}</p>
        </div>
        <div>
          <h3 className={cn('text-lg leading-snug font-semibold wrap-anywhere', oneLine)}>{listing.title}</h3>
          <p className="mt-1 wrap-anywhere">
            <span className={cn('block', oneLine)}>
              {listing.venueName}
              {listing.distanceMeters != null && (
                <span className="font-semibold whitespace-nowrap">
                  {' '}
                  · {formatDistance(listing.distanceMeters)}
                </span>
              )}
            </span>
            <span className={cn('block text-sm text-muted-foreground', oneLine)}>
              {listing.district}, {listing.city}
            </span>
          </p>
          <p className={cn('mt-1.5 text-sm text-muted-foreground', oneLine)}>{facts.join(' · ')}</p>
        </div>
        <div className="col-start-2 flex flex-wrap items-center gap-3 @xl:col-start-3 @xl:max-w-56 @xl:flex-col @xl:items-end @xl:justify-center">
          <Slots accepted={listing.accepted} slots={listing.slots} closed={isClosed(listing.status)} />
          {badge}
        </div>
      </div>
    </div>
  )
}

export function RowSkeletons() {
  return (
    <div role="status" aria-label="Đang tải danh sách kèo" className="divide-y">
      {[0, 1, 2, 3].map((key) => (
        <div key={key} className="grid grid-cols-[4.75rem_1fr] gap-4 py-5 sm:grid-cols-[6.5rem_1fr] sm:gap-6">
          <Skeleton className="h-10" />
          <div className="space-y-2.5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}
