import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/page-header'
import { Pages } from '@/components/pages'
import { EmptyState, ErrorState } from '@/components/states'
import { ListingStatus, RequestStatus } from '@/components/status'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Listing } from '@/lib/api'
import { useNow } from '@/lib/use-now'
import { endOf } from './actions'
import { ListingRow, RowSkeletons } from './listing-row'
import { useMyListings } from './queries'

type Mine = NonNullable<ReturnType<typeof useMyListings>['data']>

const isPast = (listing: Listing, now: Date) =>
  ['completed', 'cancelled', 'expired'].includes(listing.status) || endOf(listing) <= now

/** Mở lần đầu vào tab đang có việc cần làm: duyệt người, xác nhận hoặc hoàn tất trận. */
function busyTab(mine: Mine, now: Date): 'joined' | 'hosting' {
  const todo = mine.hosting.some(
    (listing) =>
      listing.pendingRequests > 0 ||
      listing.status === 'matched' ||
      (listing.status === 'confirmed' && endOf(listing) <= now),
  )
  return todo || mine.joinedTotal === 0 ? 'hosting' : 'joined'
}

export function MyListingsPage() {
  const [params] = useSearchParams()
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '') || 1)
  const mine = useMyListings(page)
  return (
    <div className="gutter">
      <title>Kèo của tôi · Matching Sports</title>
      <PageHeader
        title="Kèo của tôi"
        action={
          <Button asChild className="max-lg:hidden">
            <Link to="/listings/new">
              <Plus aria-hidden="true" />
              Tạo kèo
            </Link>
          </Button>
        }
      />
      {mine.isPending ? (
        <RowSkeletons />
      ) : mine.isError ? (
        <ErrorState error={mine.error} retry={() => void mine.refetch()} />
      ) : (
        <Groups mine={mine.data} />
      )}
    </div>
  )
}

function Groups({ mine }: { mine: Mine }) {
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const asked = params.get('tab')
  const tab = asked === 'joined' || asked === 'hosting' ? asked : busyTab(mine, now)
  // `toSorted` giữ nguyên thứ tự thời gian trong hai nửa.
  const hosting = mine.hosting.toSorted(
    (a, b) => Number(b.pendingRequests > 0) - Number(a.pendingRequests > 0),
  )

  const pages = (of: 'joined' | 'hosting', total: number) => (
    <Pages
      page={mine.page}
      count={Math.ceil(total / mine.pageSize)}
      link={(page) => `?${new URLSearchParams({ tab: of, page: String(page) })}`}
    />
  )

  return (
    <Tabs value={tab} onValueChange={(next) => setParams({ tab: next }, { replace: true })}>
      <TabsList>
        <TabsTrigger value="joined">Tham gia</TabsTrigger>
        <TabsTrigger value="hosting">Tôi tổ chức</TabsTrigger>
      </TabsList>
      <TabsContent value="joined" className="pt-6">
        {mine.joinedTotal === 0 ? (
          <EmptyState
            title="Bạn chưa xin vào kèo nào"
            action={
              <Button asChild>
                <Link to="/">Tìm kèo</Link>
              </Button>
            }
          >
            Kèo bạn xin vào sẽ nằm ở đây, kèm trạng thái duyệt.
          </EmptyState>
        ) : (
          <Timeline
            listings={mine.joined}
            pages={pages('joined', mine.joinedTotal)}
            now={now}
            badge={(listing) =>
              listing.requestStatus === 'accepted' ? (
                <ListingStatus status={listing.status} />
              ) : (
                <RequestStatus
                  status={listing.requestStatus}
                  label={listing.lateWithdrawn ? 'Đã báo không tới' : undefined}
                />
              )
            }
          />
        )}
      </TabsContent>
      <TabsContent value="hosting" className="pt-6">
        {mine.hostingTotal === 0 ? (
          <EmptyState
            title="Bạn chưa tạo kèo nào"
            action={
              <Button asChild>
                <Link to="/listings/new">Tạo kèo</Link>
              </Button>
            }
          >
            Đặt được sân mà thiếu người? Đăng kèo để người khác xin vào.
          </EmptyState>
        ) : (
          <Timeline
            listings={hosting}
            pages={pages('hosting', mine.hostingTotal)}
            now={now}
            badge={(listing) => (
              <>
                <ListingStatus status={listing.status} />
                {listing.pendingRequests > 0 && (
                  <span className="text-sm font-bold text-primary">
                    {listing.pendingRequests} người đang chờ duyệt
                  </span>
                )}
              </>
            )}
          />
        )}
      </TabsContent>
    </Tabs>
  )
}

const PAST_SHOWN = 5

function Timeline<T extends Listing>(props: {
  listings: T[]
  pages: ReactNode
  now: Date
  badge: (listing: T) => ReactNode
}) {
  const { past = [], upcoming = [] } = Object.groupBy(props.listings, (listing) =>
    isPast(listing, props.now) ? 'past' : 'upcoming',
  )
  const rows = (listings: T[]) => (
    <ul className="-mx-3 divide-y sm:-mx-4">
      {listings.map((listing) => (
        <ListingRow key={listing.id} listing={listing} badge={props.badge(listing)} showDay />
      ))}
    </ul>
  )
  return (
    <div className="space-y-10">
      <section>
        <h2 className="display border-b-2 border-foreground pb-2 text-2xl">Sắp tới</h2>
        {upcoming.length > 0 ? (
          rows(upcoming)
        ) : (
          <p className="py-5 text-muted-foreground">Chưa có trận nào sắp tới.</p>
        )}
      </section>
      {past.length > 0 && (
        <details open={past.length <= PAST_SHOWN}>
          <summary className="min-h-11 cursor-pointer border-b-2 border-foreground pb-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
            <h2 className="display inline text-2xl">Đã qua ({past.length})</h2>
          </summary>
          {rows(past)}
        </details>
      )}
      {props.pages}
    </div>
  )
}
