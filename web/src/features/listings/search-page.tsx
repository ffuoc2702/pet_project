import { cn } from 'cn'
import { BellRing, List, LocateFixed, Map as MapIcon, Search, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ViewSwitch } from '@/components/choice'
import { Court } from '@/components/court'
import { PendingButton } from '@/components/form'
import { Pages } from '@/components/pages'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { PlaceSearch } from '@/features/places/place-search'
import { useMyLocation } from '@/features/places/use-my-location'
import type { Listing } from '@/lib/api'
import { formatDay, formatDistance } from '@/lib/format'
import { useSession } from '@/lib/session'
import { useWideScreen } from '@/lib/use-media'
import { CompactFilters, WideFilters } from './filter-controls'
import { RADII, useFilters } from './filters'
import { ListingRow, RowSkeletons } from './listing-row'
import { MapPanel } from './map-panel'
import { useMapListings, useSearch, useSports } from './queries'

/** Giữ nguyên tham chiếu để bản đồ không dựng lại ghim khi chưa có dữ liệu. */
const none: Listing[] = []

/** Bản đồ cao vừa màn hình dưới thanh lọc, nên cuộn tới đó thì mới thấy trọn. */
const bringIntoView = (element: HTMLElement | null) => element?.scrollIntoView()

type SearchState = ReturnType<typeof useFilters>

export function SearchPage() {
  const search = useFilters()
  const wide = useWideScreen()
  const sports = useSports().data ?? []
  const results = useSearch(search.filters, search.page)
  const mapListings = useMapListings(search.filters, wide || search.mapOpen).data?.items ?? none
  const [hoveredId, setHoveredId] = useState<string>()
  const [chosenId, setChosenId] = useState<string>()
  const total = results.data?.total ?? 0

  return (
    <>
      <title>Tìm kèo · Matching Sports</title>
      <Hero search={search} />
      <div className="sticky top-0 z-20 border-b bg-background">
        <div className="gutter">
          {wide ? (
            <WideFilters search={search} sports={sports} />
          ) : (
            <CompactFilters search={search} sports={sports} resultLabel={`Xem ${total} kèo`} />
          )}
        </div>
      </div>

      {search.mapOpen && !wide ? (
        <div ref={bringIntoView} className="scroll-mt-15">
          <MapPanel
            className="relative h-[calc(100dvh-3.75rem-var(--dock))] min-h-96"
            listings={mapListings}
            total={total}
            search={search}
          />
        </div>
      ) : (
        <div className="gutter grid gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
          <section aria-label="Danh sách kèo" className="min-w-0">
            <Results search={search} results={results} highlightedId={chosenId} onHighlight={setHoveredId} />
          </section>
          {wide && (
            <MapPanel
              className="sticky top-[5.75rem] h-[calc(100dvh-7.25rem)] overflow-hidden rounded-lg"
              listings={mapListings}
              total={total}
              search={search}
              hoveredId={hoveredId}
              onActiveChange={setChosenId}
            />
          )}
        </div>
      )}

      {!wide && (
        <div className="pointer-events-none sticky bottom-[calc(var(--dock)+1rem)] z-20 -mt-15 flex justify-center">
          <ViewSwitch
            className="pointer-events-auto"
            label="Cách xem"
            value={search.mapOpen ? 'map' : 'list'}
            options={[
              { value: 'list', label: 'Danh sách', icon: List },
              { value: 'map', label: 'Bản đồ', icon: MapIcon },
            ]}
            onChange={(view) => search.showMap(view === 'map')}
          />
        </div>
      )}
    </>
  )
}

function Hero({ search }: { search: SearchState }) {
  const guest = useSession((state) => state.ready && !state.user)
  const wide = useWideScreen()
  const welcome = wide && guest && search.activeCount === 0
  return (
    <section className="overflow-x-clip bg-field text-field-foreground">
      <div
        className={cn(
          'gutter',
          welcome
            ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-x-8 gap-y-6 overflow-y-clip py-10'
            : 'py-5 lg:flex lg:items-center lg:gap-10',
        )}
      >
        <h1 className={cn('sign-title', welcome ? 'self-end text-6xl' : 'shrink-0 text-[2.5rem]')}>
          Tìm kèo còn chỗ
        </h1>
        {welcome && (
          <Court className="col-start-2 row-span-2 row-start-1 -my-12 -mr-28 w-[calc(100%+7rem)] -rotate-3" />
        )}
        <SearchBox
          search={search}
          className={
            welcome ? 'self-start' : 'mt-3 flex-1 lg:mt-0 lg:flex lg:flex-wrap lg:items-center lg:gap-x-2'
          }
        />
      </div>
    </section>
  )
}

function SearchBox({ search, className }: { search: SearchState; className: string }) {
  const { filters, change, searchNear } = search
  const current = filters.q ?? filters.area?.name ?? ''
  const [text, setText] = useState(current)
  const [shown, setShown] = useState(current)
  // URL đổi từ nơi khác (Back, bỏ bộ lọc) thì ô nhập theo URL.
  if (shown !== current) {
    setShown(current)
    setText(current)
  }
  const location = useMyLocation(searchNear)
  const quiet = 'text-field-foreground hover:bg-white/25 hover:text-field-foreground'

  return (
    <div className={className}>
      <form
        role="search"
        className="flex min-w-0 flex-1 gap-2 max-lg:max-w-2xl"
        onSubmit={(event) => {
          event.preventDefault()
          change({ q: text.trim() })
        }}
      >
        <div className="min-w-0 flex-1">
          <PlaceSearch
            type="search"
            enterKeyHint="search"
            aria-label="Tìm theo sân hoặc khu vực"
            placeholder="Sân, quận, thành phố…"
            className="h-12 border-transparent"
            value={text}
            onChange={setText}
            onSearchText={(q) => change({ q })}
            onPick={(place) =>
              searchNear({ lat: place.latitude, lng: place.longitude, name: place.name }, { q: undefined })
            }
          />
        </div>
        <Button type="submit" className="h-12 max-sm:px-4">
          <Search aria-hidden="true" />
          <span className="max-sm:sr-only">Tìm</span>
        </Button>
      </form>
      <div className="mt-1 -ml-3 flex flex-wrap items-center">
        <PendingButton variant="ghost" className={quiet} pending={location.pending} onClick={location.locate}>
          {!location.pending && <LocateFixed aria-hidden="true" />}
          Gần tôi
        </PendingButton>
        {filters.area && (
          <Button variant="ghost" className={quiet} onClick={search.clearArea}>
            <X aria-hidden="true" />
            Bỏ vị trí
          </Button>
        )}
        <p role="status" className="px-3 text-sm font-medium">
          {location.problem}
        </p>
      </div>
    </div>
  )
}

function Results(props: {
  search: SearchState
  results: ReturnType<typeof useSearch>
  highlightedId?: string
  onHighlight: (id: string | undefined) => void
}) {
  const { search, results } = props
  const { area } = search.filters
  if (results.isPending) return <RowSkeletons />
  if (results.isError) return <ErrorState error={results.error} retry={() => void results.refetch()} />
  const { items, total, page, pageSize } = results.data
  if (items.length === 0 && total > 0) {
    return (
      <EmptyState
        title="Hết kèo để xem"
        action={
          <Button asChild>
            <Link to={search.pageLink(1)}>Về trang đầu</Link>
          </Button>
        }
      >
        Kết quả chỉ có {Math.ceil(total / pageSize)} trang.
      </EmptyState>
    )
  }
  if (items.length === 0) return <NoResults search={search} />

  const row = (listing: Listing) => (
    <ListingRow
      key={listing.id}
      listing={listing}
      showDay={area !== undefined}
      highlighted={listing.id === props.highlightedId}
      onHighlight={(on) => props.onHighlight(on ? listing.id : undefined)}
    />
  )
  return (
    <div className={results.isPlaceholderData ? 'opacity-60' : undefined}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p role="status" className="text-muted-foreground">
          {total} kèo{' '}
          {area ? `trong ${formatDistance(area.radius)} quanh ${area.name ?? 'vị trí đã chọn'}` : 'đang mở'}
        </p>
        {search.activeCount > 0 && (
          <Button asChild variant="ghost" className="-mx-3 px-3 text-primary">
            <Link to={search.watchLink()}>
              <BellRing aria-hidden="true" />
              Theo dõi tìm kiếm này
            </Link>
          </Button>
        )}
      </div>
      {area ? (
        // Đang xếp theo khoảng cách nên không gom theo ngày.
        <ul className="-mx-3 divide-y sm:-mx-4">{items.map(row)}</ul>
      ) : (
        Object.entries(Object.groupBy(items, (item) => formatDay(item.startsAt))).map(([day, listings]) => (
          <section key={day} className="mb-8">
            <h2 className="border-b-2 border-foreground pb-2 text-lg font-bold first-letter:uppercase">
              {day}
            </h2>
            <ul className="-mx-3 divide-y sm:-mx-4">{listings?.map(row)}</ul>
          </section>
        ))
      )}
      <Pages page={page} count={Math.ceil(total / pageSize)} link={search.pageLink} />
    </div>
  )
}

function NoResults({ search }: { search: SearchState }) {
  const { area } = search.filters
  const wider = area && RADII.find((radius) => radius > area.radius)
  if (search.activeCount === 0) {
    return (
      <EmptyState
        title="Chưa có kèo nào đang mở"
        action={
          <Button asChild>
            <Link to="/listings/new">Tạo kèo</Link>
          </Button>
        }
      >
        Bạn có thể tự tạo kèo và chờ người khác xin vào.
      </EmptyState>
    )
  }
  return (
    <EmptyState
      title="Chưa có kèo nào khớp"
      action={
        <div className="flex flex-wrap justify-center gap-3">
          {area && wider && (
            <Button onClick={() => search.searchNear({ ...area, radius: wider })}>
              Tìm trong {formatDistance(wider)}
            </Button>
          )}
          <Button asChild variant={wider ? 'outline' : 'default'}>
            <Link to={search.watchLink()}>
              <BellRing aria-hidden="true" />
              Theo dõi tìm kiếm này
            </Link>
          </Button>
          <Button variant="outline" onClick={search.reset}>
            Bỏ bộ lọc
          </Button>
          <Button asChild variant="outline">
            <Link to="/listings/new">Tạo kèo</Link>
          </Button>
        </div>
      }
    >
      Nới bộ lọc, bật theo dõi để được báo khi có kèo mới, hoặc tự tạo kèo.
    </EmptyState>
  )
}
