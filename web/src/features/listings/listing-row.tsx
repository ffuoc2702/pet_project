import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Slots } from '@/components/jersey'
import { Skeleton } from '@/components/ui/skeleton'
import type { Listing } from '@/lib/api'
import { formatFee, formatLevels, formatTime } from '@/lib/format'

export type RowData = Omit<Listing, 'id' | 'hostId' | 'sportCode' | 'sideSize'>

/** Đọc theo thứ tự người chơi quyết định: mấy giờ, ở đâu, còn chỗ không. */
export function ListingRow(props: { listing: Listing; badge?: ReactNode }) {
  return (
    <li>
      <Link
        to={`/listings/${props.listing.id}`}
        className="block rounded-lg px-3 py-5 transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring sm:px-4"
      >
        <RowContent listing={props.listing} badge={props.badge} />
      </Link>
    </li>
  )
}

export function RowContent({ listing, badge }: { listing: RowData; badge?: ReactNode }) {
  return (
    // Bố cục theo bề rộng của khung chứa, vì hàng này còn nằm trong khung xem trước hẹp.
    <div className="@container">
      <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-4 gap-y-3 @xl:grid-cols-[6.5rem_minmax(0,1fr)_auto] @xl:gap-x-6">
        <div>
          <p className="display text-3xl text-field-title tabular-nums @xl:text-4xl">
            {formatTime(listing.startsAt)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{listing.durationMinutes} phút</p>
        </div>
        <div>
          <h3 className="text-lg leading-snug font-semibold break-words">{listing.title}</h3>
          <p className="mt-1 break-words">
            {listing.venueName}
            <span className="text-muted-foreground">
              , {listing.district}, {listing.city}
            </span>
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {listing.sportName} {listing.formatName.toLowerCase()} ·{' '}
            {formatLevels(listing.levelMin, listing.levelMax)} ·{' '}
            <span className="whitespace-nowrap">{formatFee(listing.feeVnd)}</span>
          </p>
        </div>
        <div className="col-start-2 flex flex-wrap items-center gap-3 @xl:col-start-3 @xl:max-w-56 @xl:flex-col @xl:items-end @xl:justify-center">
          <Slots accepted={listing.accepted} slots={listing.slots} />
          {badge}
        </div>
      </div>
    </div>
  )
}

export function RowSkeletons() {
  return (
    <div aria-busy="true" aria-label="Đang tải danh sách kèo" className="divide-y">
      {[0, 1, 2, 3].map((key) => (
        <div key={key} className="grid grid-cols-[6.5rem_1fr] gap-6 px-4 py-5">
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
