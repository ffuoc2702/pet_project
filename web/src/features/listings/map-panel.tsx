import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ListingMap } from '@/components/map'
import { Button } from '@/components/ui/button'
import type { Listing } from '@/lib/api'
import { formatDay, formatTime } from '@/lib/format'
import type { useFilters } from './filters'
import { RowContent } from './listing-row'

type Props = {
  listings: Listing[]
  total: number
  search: ReturnType<typeof useFilters>
  /** Kèo đang được rê chuột trong danh sách bên cạnh. */
  hoveredId?: string
  onActiveChange?: (id: string | undefined) => void
  className?: string
}

/** Bản đồ kèo, kèm khung tóm tắt ở đáy khi chọn một ghim. */
export function MapPanel({ listings, total, search, hoveredId, onActiveChange, className }: Props) {
  const [chosen, setChosen] = useState<{ ids: string[]; active: string }>()
  const pins = useMemo(
    () =>
      listings.map((listing) => {
        const time = formatTime(listing.startsAt)
        const left = listing.slots - listing.accepted
        return {
          id: listing.id,
          lat: listing.latitude,
          lng: listing.longitude,
          text: `${time} · ${left}`,
          label: `${time}, ${formatDay(listing.startsAt)}, ${listing.venueName}, còn ${left} chỗ`,
        }
      }),
    [listings],
  )
  const shown = chosen ? listings.filter((listing) => chosen.ids.includes(listing.id)) : []
  const active = shown.find((listing) => listing.id === chosen?.active)?.id ?? shown[0]?.id

  function choose(next: typeof chosen) {
    setChosen(next)
    onActiveChange?.(next?.active)
  }

  return (
    <div className={className}>
      <ListingMap
        className="size-full"
        pins={pins}
        activeId={hoveredId ?? active}
        area={search.filters.area}
        onSelect={([first, ...more]) => {
          if (!first) return
          // Một ghim: vuốt được qua mọi kèo. Nhiều kèo cùng sân: chỉ vuốt trong sân đó.
          const ids = more.length > 0 ? [first, ...more] : listings.map((listing) => listing.id)
          choose({ ids, active: first })
        }}
        onSearchHere={(center, radius) => search.searchNear({ ...center, radius })}
      />
      {active === undefined && total > listings.length && listings.length > 0 && (
        <p className="absolute inset-x-3 top-3 mr-14 w-fit rounded-md bg-popover px-3 py-2 text-sm shadow-float">
          Hiện {listings.length}/{total} kèo. Lọc thêm để thấy đủ.
        </p>
      )}
      {chosen && active !== undefined && (
        <Tray
          listings={shown}
          active={active}
          onActive={(id) => choose({ ...chosen, active: id })}
          onClose={() => choose(undefined)}
        />
      )}
    </div>
  )
}

/** Khi chưa cuộn qua đầu trang, đáy bản đồ còn nằm dưới mép màn hình. */
const bringIntoView = (element: HTMLElement | null) => element?.scrollIntoView({ block: 'nearest' })

function Tray(props: {
  listings: Listing[]
  active: string
  onActive: (id: string) => void
  onClose: () => void
}) {
  const track = useRef<HTMLUListElement>(null)
  const index = props.listings.findIndex((listing) => listing.id === props.active)

  useEffect(() => {
    const list = track.current
    list?.scrollTo({ left: index * list.clientWidth })
  }, [index])

  return (
    <section
      ref={bringIntoView}
      aria-label="Kèo đang chọn"
      className="absolute inset-x-3 bottom-3 scroll-mb-4 rounded-lg bg-popover text-popover-foreground shadow-float max-lg:bottom-20"
    >
      <ul
        ref={track}
        onScrollEnd={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget
          const listing = props.listings[Math.round(scrollLeft / clientWidth)]
          if (listing && listing.id !== props.active) props.onActive(listing.id)
        }}
        className="flex snap-x snap-mandatory items-end overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        {props.listings.map((listing) => (
          <li key={listing.id} className="w-full shrink-0 snap-center" inert={listing.id !== props.active}>
            <Link
              to={`/listings/${listing.id}`}
              className="block rounded-lg p-4 pr-12 outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
            >
              <RowContent listing={listing} showDay compact />
            </Link>
          </li>
        ))}
      </ul>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Đóng"
        className="absolute top-1 right-1"
        onClick={props.onClose}
      >
        <X aria-hidden="true" />
      </Button>
      {props.listings.length > 1 && (
        <p className="absolute right-4 bottom-4 text-sm text-muted-foreground tabular-nums">
          {index + 1}/{props.listings.length}
        </p>
      )}
    </section>
  )
}
