import { cn } from 'cn'
import { Navigation } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { ActionDock } from '@/components/action-dock'
import { ContactPanel } from '@/components/contact-panel'
import { Slots } from '@/components/jersey'
import { LevelRange } from '@/components/level-range'
import { VenueMap } from '@/components/map'
import { directionsUrl } from '@/components/map/geo'
import { Notice } from '@/components/notice'
import { PlayerCard } from '@/components/player'
import { ShareButton } from '@/components/share-button'
import { EmptyState, ErrorState } from '@/components/states'
import { ListingStatus } from '@/components/status'
import { StatusTimeline } from '@/components/status-timeline'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError, type JoinRequest, type ListingDetail } from '@/lib/api'
import {
  formatDay,
  formatDuration,
  formatFee,
  formatGender,
  formatLevels,
  formatMoment,
  formatTime,
} from '@/lib/format'
import { useSession } from '@/lib/session'
import { useWideScreen } from '@/lib/use-media'
import { useNow } from '@/lib/use-now'
import { ActionButton } from './action-button'
import { situationOf } from './actions'
import { isClosed } from './listing-row'
import { useJoinRequests, useListing } from './queries'
import { Requests } from './requests'
import { shareText } from './share-text'

export function ListingPage() {
  const { id = '' } = useParams()
  const listing = useListing(id)
  if (listing.isPending) {
    return (
      <div className="gutter space-y-4 py-12" role="status" aria-label="Đang tải kèo">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  if (listing.isError) {
    // `BAD_REQUEST` là id trên đường dẫn sai dạng: với người dùng cũng là một kèo không có.
    const hidden =
      listing.error instanceof ApiError && ['NOT_FOUND', 'BAD_REQUEST'].includes(listing.error.code)
    return (
      <div className="gutter py-12">
        {hidden ? (
          <HiddenListing />
        ) : (
          <ErrorState error={listing.error} retry={() => void listing.refetch()} />
        )}
      </div>
    )
  }
  return <Detail listing={listing.data} />
}

/** Kèo đã đóng chỉ người liên quan xem được, nên đường dẫn cũ trong nhóm chat hay dẫn tới đây. */
function HiddenListing() {
  const guest = useSession((state) => !state.user)
  const location = useLocation()
  return (
    <>
      <title>Không xem được kèo · Matching Sports</title>
      <EmptyState
        heading="h1"
        title="Không xem được kèo này"
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/">Xem các kèo đang mở</Link>
            </Button>
            {guest && (
              <Button asChild variant="outline">
                <Link to="/login" state={{ from: location.pathname }}>
                  Đăng nhập
                </Link>
              </Button>
            )}
          </div>
        }
      >
        Kèo có thể đã kết thúc, bị hủy, hoặc đường dẫn không đúng.
      </EmptyState>
    </>
  )
}

function Detail({ listing }: { listing: ListingDetail }) {
  const signedIn = useSession((state) => state.user !== null)
  const wide = useWideScreen()
  const now = useNow()
  const { note, primary, secondary } = situationOf(listing, signedIn, now)
  const requests = useJoinRequests(listing.id, listing.isHost)
  const absent = requests.data?.filter((request) => request.lateWithdrawnAt) ?? []
  const shareable = !['completed', 'cancelled', 'expired'].includes(listing.status)

  const share = shareable && (
    <ShareButton
      title={listing.title}
      text={shareText(listing)}
      url={`${location.origin}/listings/${listing.id}`}
    />
  )
  const actionCard = (
    <section aria-label="Việc của bạn" className="space-y-4">
      <Slots accepted={listing.accepted} slots={listing.slots} closed={isClosed(listing.status)} />
      <p className="font-semibold text-pretty">{note}</p>
      <div className="flex flex-wrap gap-3 empty:hidden lg:flex-col">
        {wide && primary && <ActionButton action={primary} listing={listing} />}
        {secondary.map((action) => (
          <ActionButton key={action} action={action} listing={listing} variant="outline" />
        ))}
        {/* Điện thoại: khi có nút chính thì nút chia sẻ nằm cạnh nó ở đáy. */}
        {(wide || !primary) && share}
      </div>
    </section>
  )
  const contact = listing.myRequest === 'accepted' && (
    <ContactPanel contact={listing.contact} name={listing.hostName} />
  )
  const progress = (
    <section>
      <h2 className="display mb-4 text-2xl">Diễn biến kèo</h2>
      <StatusTimeline status={listing.status} note={timelineNote(listing)} />
    </section>
  )

  return (
    <article>
      <title>{`${listing.title} · Matching Sports`}</title>
      <header className="bg-field text-field-foreground">
        <div className="gutter grid gap-x-10 gap-y-5 py-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-end lg:py-12">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="font-semibold">
                {listing.sportName} {listing.formatName.toLowerCase()}
              </p>
              <ListingStatus status={listing.status} className="bg-card text-foreground" />
            </div>
            <h1
              className={cn(
                'sign-title mt-3 wrap-anywhere sm:text-5xl',
                listing.title.length > 45 ? 'text-4xl' : 'text-[2.5rem]',
              )}
            >
              {listing.title}
            </h1>
          </div>
          <p className="flex flex-wrap items-baseline gap-x-3 text-lg lg:block lg:border-l-2 lg:border-field-title lg:pl-6">
            <span className="display text-4xl tabular-nums lg:block lg:text-7xl">
              {formatTime(listing.startsAt)}
            </span>
            <span className="font-semibold first-letter:uppercase lg:mt-1 lg:block">
              {formatDay(listing.startsAt)}
            </span>
          </p>
        </div>
      </header>

      <div className="gutter grid gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:py-10">
        <div className="min-w-0 space-y-10">
          {absent.map((request) => (
            <AbsenceNotice key={request.id} request={request} />
          ))}
          {!wide && actionCard}
          {!wide && contact}
          {listing.isHost && <Requests listing={listing} requests={requests} now={now} />}
          <Facts listing={listing} />
          <Venue listing={listing} />
          {!wide && progress}
        </div>
        {wide && (
          <aside className="sticky top-6 h-fit space-y-8">
            <div className="rounded-lg border bg-card p-5">{actionCard}</div>
            {contact}
            {progress}
          </aside>
        )}
        {!wide && primary && (
          <ActionDock>
            <ActionButton
              action={primary}
              listing={listing}
              className="min-w-0 flex-1 shrink px-3 leading-tight text-balance whitespace-normal"
            />
            {share}
          </ActionDock>
        )}
      </div>
    </article>
  )
}

function timelineNote(listing: ListingDetail): string | undefined {
  if (listing.status === 'open') return `Nhận người đến ${formatMoment(listing.cutoff)}`
  if (listing.status === 'cancelled' && listing.cancelReason) return `Lý do: ${listing.cancelReason}`
  return undefined
}

function AbsenceNotice({ request }: { request: JoinRequest }) {
  return (
    <Notice tone="warning" title={`${request.playerName} báo không tới được`}>
      {request.withdrawReason}
    </Notice>
  )
}

function Venue({ listing }: { listing: ListingDetail }) {
  const point = { lat: listing.latitude, lng: listing.longitude }
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display text-2xl">Sân</h2>
          <p className="mt-2 text-lg font-semibold wrap-anywhere">{listing.venueName}</p>
          <p className="wrap-anywhere text-muted-foreground">
            {listing.district}, {listing.city}
          </p>
        </div>
        <Button asChild variant="outline">
          <a href={directionsUrl(point)} target="_blank" rel="noreferrer">
            <Navigation aria-hidden="true" />
            Chỉ đường
          </a>
        </Button>
      </div>
      <VenueMap className="mt-4 h-60 rounded-lg" point={point} name={listing.venueName} />
    </section>
  )
}

/** Bảng thông tin kẻ dòng; hai điều quyết định có xin vào hay không đứng đầu. */
function Facts({ listing }: { listing: ListingDetail }) {
  const gender = formatGender(listing.gender)
  return (
    <section>
      <h2 className="display border-b-2 border-foreground pb-2 text-2xl">Thông tin kèo</h2>
      <dl className="divide-y">
        <Fact label="Trình độ">
          <LevelRange min={listing.levelMin} max={listing.levelMax} className="mr-2" />
          {formatLevels(listing.levelMin, listing.levelMax)}
        </Fact>
        <Fact label="Chi phí">{formatFee(listing)}</Fact>
        {gender && <Fact label="Giới tính">{gender}</Fact>}
        <Fact label="Thời lượng">{formatDuration(listing.durationMinutes)}</Fact>
        <Fact label="Hạn nhận người">{formatMoment(listing.cutoff)}</Fact>
        <Fact label="Tình trạng sân">{listing.courtBooked ? 'Đã đặt sân' : 'Chưa đặt sân'}</Fact>
        {listing.ballNote && <Fact label="Cầu, bóng">{listing.ballNote}</Fact>}
        {listing.isHost && listing.contact && <Fact label="Liên hệ của bạn">{listing.contact}</Fact>}
        {listing.note && (
          <Fact label="Ghi chú">
            <span className="block max-w-prose font-normal whitespace-pre-line">{listing.note}</span>
          </Fact>
        )}
      </dl>
      {!listing.isHost && (
        <div className="border-t">
          <PlayerCard name={listing.hostName} role="Chủ kèo" />
        </div>
      )}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 py-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold wrap-anywhere">{children}</dd>
    </div>
  )
}
