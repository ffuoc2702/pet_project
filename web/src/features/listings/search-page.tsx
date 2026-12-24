import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Court } from '@/components/court'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Listing } from '@/lib/api'
import { formatDay, levelOptions, type DayFilter } from '@/lib/format'
import { ListingRow, RowSkeletons } from './listing-row'
import { useSearch, useSports, type SearchFilters } from './queries'

const days: { value: DayFilter; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'tomorrow', label: 'Ngày mai' },
  { value: 'weekend', label: 'Cuối tuần' },
]

/** Bộ lọc nằm trên URL: chia sẻ được, và nút Back hoạt động đúng. */
function useFilters() {
  const [params, setParams] = useSearchParams()
  const filters: SearchFilters = {
    q: params.get('q') ?? undefined,
    sport: params.get('sport') ?? undefined,
    day: days.find((day) => day.value === params.get('day'))?.value,
    level: Number(params.get('level')) || undefined,
    page: Number(params.get('page')) || 1,
  }
  const change = (name: Exclude<keyof SearchFilters, 'page'>, value?: string | number) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('page')
        if (value) next.set(name, String(value))
        else next.delete(name)
        return next
      },
      { preventScrollReset: true },
    )
  const pageLink = (page: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(page))
    return `?${next}`
  }
  const reset = () => setParams({}, { preventScrollReset: true })
  return { filters, change, pageLink, reset }
}

export function SearchPage() {
  const { filters, change, pageLink, reset } = useFilters()
  const sports = useSports()
  const search = useSearch(filters)
  const filtered = Boolean(filters.q || filters.sport || filters.day || filters.level)

  return (
    <>
      <title>Tìm kèo · Matching Sports</title>
      <section className="overflow-hidden bg-field text-field-foreground">
        <div className="gutter grid items-center gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:py-14">
          <div>
            <h1 className="display text-5xl text-field-title sm:text-6xl">Tìm kèo còn chỗ</h1>
            <p className="mt-4 max-w-md text-lg">
              Chọn một buổi, gửi yêu cầu. Chủ kèo nhận là bạn có chỗ trên sân.
            </p>
            <form
              role="search"
              className="mt-7 flex max-w-lg gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                change('q', String(new FormData(event.currentTarget).get('q')).trim())
              }}
            >
              <Input
                key={filters.q}
                name="q"
                type="search"
                defaultValue={filters.q}
                aria-label="Tìm theo sân hoặc khu vực"
                placeholder="Tên sân, quận, thành phố…"
                className="h-12 border-transparent"
              />
              <Button type="submit" className="h-12">
                <Search aria-hidden="true" />
                Tìm
              </Button>
            </form>
          </div>
          <Court className="-mb-44 w-full max-sm:w-[130%] sm:-mb-24 lg:-my-6 lg:-mr-28 lg:w-[calc(100%+7rem)] lg:-rotate-3" />
        </div>
      </section>

      <section className="gutter relative bg-background pt-8" aria-label="Danh sách kèo">
        <div className="space-y-3">
          <ChipRow>
            <ChipGroup
              label="Môn"
              value={filters.sport}
              options={sports.data?.map(({ code, name }) => ({ value: code, label: name })) ?? []}
              onChange={(value) => change('sport', value)}
            />
          </ChipRow>
          <ChipRow>
            <ChipGroup
              label="Ngày"
              value={filters.day}
              options={days}
              onChange={(value) => change('day', value)}
            />
            <ChipGroup
              label="Trình độ"
              value={filters.level}
              options={levelOptions}
              onChange={(value) => change('level', value)}
            />
          </ChipRow>
        </div>

        <div className="mt-8">
          {search.isPending ? (
            <RowSkeletons />
          ) : search.isError ? (
            <ErrorState error={search.error} retry={() => void search.refetch()} />
          ) : search.data.items.length === 0 ? (
            <EmptyState
              title={filtered ? 'Chưa có kèo nào khớp' : 'Chưa có kèo nào đang mở'}
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  {filtered && (
                    <Button variant="outline" onClick={reset}>
                      Bỏ bộ lọc
                    </Button>
                  )}
                  <Button asChild>
                    <Link to="/listings/new">Tạo kèo</Link>
                  </Button>
                </div>
              }
            >
              Bạn có thể tự tạo kèo và chờ người khác xin vào.
            </EmptyState>
          ) : (
            <div className={search.isPlaceholderData ? 'opacity-60' : undefined}>
              <p className="sr-only" role="status">{`${search.data.total} kèo đang mở`}</p>
              <DayGroups items={search.data.items} />
              <Pages
                page={search.data.page}
                count={Math.ceil(search.data.total / search.data.pageSize)}
                link={pageLink}
              />
            </div>
          )}
        </div>
      </section>
    </>
  )
}

function DayGroups({ items }: { items: Listing[] }) {
  const groups = Object.entries(Object.groupBy(items, (item) => formatDay(item.startsAt)))
  return groups.map(([day, listings]) => (
    <section key={day} className="mb-8">
      <h2 className="border-b-2 border-foreground pb-2 text-lg font-bold first-letter:uppercase">{day}</h2>
      <ul className="-mx-3 divide-y sm:-mx-4">
        {listings?.map((listing) => (
          <ListingRow key={listing.id} listing={listing} />
        ))}
      </ul>
    </section>
  ))
}

/** Điện thoại: mỗi hàng lọc cuộn ngang để danh sách kèo hiện ra sớm. Màn rộng: xuống dòng. */
function ChipRow({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 flex gap-6 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:gap-y-3 sm:overflow-visible sm:px-0">
      {children}
    </div>
  )
}

function ChipGroup<T extends string | number>(props: {
  label: string
  value: T | undefined
  options: { value: T; label: string }[]
  onChange: (value: T | undefined) => void
}) {
  return (
    <div role="group" aria-label={props.label} className="flex shrink-0 gap-2 sm:flex-wrap">
      {props.options.map((option) => {
        const active = option.value === props.value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => props.onChange(active ? undefined : option.value)}
            className="h-11 shrink-0 rounded-md border border-input px-4 text-sm font-medium transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

function Pages({ page, count, link }: { page: number; count: number; link: (page: number) => string }) {
  if (count <= 1) return null
  return (
    <nav aria-label="Phân trang" className="flex items-center justify-center gap-4">
      {page > 1 && (
        <Button asChild variant="outline">
          <Link to={link(page - 1)}>Trang trước</Link>
        </Button>
      )}
      <span className="text-sm text-muted-foreground tabular-nums">
        Trang {page}/{count}
      </span>
      {page < count && (
        <Button asChild variant="outline">
          <Link to={link(page + 1)}>Trang sau</Link>
        </Button>
      )}
    </nav>
  )
}
