import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { toast } from 'sonner'
import { Field, PendingButton } from '@/components/form'
import { Slots } from '@/components/jersey'
import { ErrorState } from '@/components/states'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { api, messageOf, unwrap, type JoinRequest, type ListingDetail } from '@/lib/api'
import { formatDay, formatDuration, formatFee, formatLevels, formatTime } from '@/lib/format'
import { useSession } from '@/lib/session'
import { useJoinRequests, useListing } from './queries'

/** Mọi thao tác trên kèo đều có thể đổi số chỗ, nên làm mới toàn bộ dữ liệu kèo. */
function useAction<T = void>(action: (input: T) => Promise<unknown>, success: string) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: action,
    onSuccess: () => toast.success(success),
    onError: (error) => toast.error(messageOf(error)),
    // Thất bại thường do người khác vừa thay đổi, nên cũng phải tải lại.
    onSettled: () => queries.invalidateQueries({ queryKey: ['listings'] }),
  })
}

export function ListingPage() {
  const { id = '' } = useParams()
  const listing = useListing(id)
  if (listing.isPending) {
    return (
      <div className="gutter space-y-4 py-12" aria-busy="true" aria-label="Đang tải kèo">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  if (listing.isError) {
    return (
      <div className="gutter py-12">
        <ErrorState error={listing.error} retry={() => void listing.refetch()} />
      </div>
    )
  }
  return <Detail listing={listing.data} />
}

function Detail({ listing }: { listing: ListingDetail }) {
  const upcoming = !listing.cancelled && new Date(listing.startsAt) > new Date()
  return (
    <article>
      <title>{`${listing.title} · Matching Sports`}</title>
      <header className="bg-field text-field-foreground">
        <div className="gutter py-10 lg:py-14">
          <p className="font-semibold">
            {listing.sportName} {listing.formatName.toLowerCase()}
          </p>
          <h1 className="display mt-2 max-w-4xl text-4xl break-words text-field-title sm:text-5xl">
            {listing.title}
          </h1>
          <p className="mt-4 text-lg first-letter:uppercase">
            {formatDay(listing.startsAt)}, lúc <strong>{formatTime(listing.startsAt)}</strong>
          </p>
        </div>
      </header>
      <div className="gutter grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-10">
          <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <Fact label="Sân">
              {listing.venueName}
              <span className="block font-normal text-muted-foreground">
                {listing.district}, {listing.city}
              </span>
            </Fact>
            <Fact label="Thời lượng">{formatDuration(listing.durationMinutes)}</Fact>
            <Fact label="Trình độ">{formatLevels(listing.levelMin, listing.levelMax)}</Fact>
            <Fact label="Chi phí">{formatFee(listing.feeVnd)}</Fact>
            <Fact label="Chủ kèo">{listing.hostName}</Fact>
            {listing.contact && <Fact label="Liên hệ">{listing.contact}</Fact>}
          </dl>
          {listing.note && (
            <section>
              <h2 className="display text-2xl">Ghi chú</h2>
              <p className="mt-3 max-w-prose break-words whitespace-pre-line">{listing.note}</p>
            </section>
          )}
          {listing.isHost && <Requests listing={listing} upcoming={upcoming} />}
        </div>
        <aside className="h-fit space-y-5 rounded-lg border bg-card p-5 lg:sticky lg:top-6">
          <Slots accepted={listing.accepted} slots={listing.slots} />
          {!upcoming ? (
            <p className="text-muted-foreground">
              {listing.cancelled ? 'Kèo này đã bị hủy.' : 'Kèo này đã bắt đầu hoặc đã kết thúc.'}
            </p>
          ) : listing.isHost ? (
            <CancelListing id={listing.id} />
          ) : (
            <JoinPanel listing={listing} />
          )}
        </aside>
      </div>
    </article>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold break-words">{children}</dd>
    </div>
  )
}

function JoinPanel({ listing }: { listing: ListingDetail }) {
  const user = useSession((state) => state.user)
  const location = useLocation()
  const [message, setMessage] = useState('')
  const path = { params: { path: { id: listing.id } } }
  const join = useAction(
    () => unwrap(api.POST('/api/listings/{id}/requests', { ...path, body: { message } })),
    'Đã gửi yêu cầu. Chờ chủ kèo duyệt nhé.',
  )
  const withdraw = useAction(
    () => unwrap(api.POST('/api/listings/{id}/requests/withdraw', path)),
    'Đã rút khỏi kèo.',
  )

  if (listing.myRequest === 'rejected') return <p>Chủ kèo đã từ chối yêu cầu của bạn.</p>
  if (listing.myRequest === 'pending' || listing.myRequest === 'accepted') {
    const accepted = listing.myRequest === 'accepted'
    return (
      <>
        <p className="font-semibold">{accepted ? 'Bạn đã có chỗ.' : 'Đang chờ chủ kèo duyệt.'}</p>
        {accepted && (
          <p className="text-sm text-muted-foreground">Liên hệ chủ kèo theo thông tin trong trang này.</p>
        )}
        <Confirm
          trigger={accepted ? 'Rút khỏi kèo…' : 'Rút yêu cầu…'}
          title={accepted ? 'Rút khỏi kèo này?' : 'Rút yêu cầu này?'}
          description={
            accepted
              ? 'Chỗ của bạn sẽ được mở lại cho người khác.'
              : 'Bạn vẫn có thể xin lại khi kèo còn chỗ.'
          }
          pending={withdraw.isPending}
          onConfirm={() => withdraw.mutate()}
        />
      </>
    )
  }
  if (listing.accepted >= listing.slots) return <p>Kèo đã đủ người. Quay lại sau nếu có người rút.</p>
  if (!user) {
    return (
      <Button asChild className="w-full">
        <Link to="/login" state={{ from: location.pathname }}>
          Đăng nhập để xin vào kèo
        </Link>
      </Button>
    )
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        join.mutate()
      }}
    >
      <Field label="Lời nhắn cho chủ kèo (không bắt buộc)">
        {(control) => (
          <Textarea
            {...control}
            value={message}
            maxLength={300}
            placeholder="Mình đá hậu vệ, có mặt trước 10 phút…"
            onChange={(event) => setMessage(event.target.value)}
          />
        )}
      </Field>
      <PendingButton type="submit" pending={join.isPending} className="w-full">
        Xin vào kèo
      </PendingButton>
    </form>
  )
}

function CancelListing({ id }: { id: string }) {
  const cancel = useAction(
    () => unwrap(api.POST('/api/listings/{id}/cancel', { params: { path: { id } } })),
    'Đã hủy kèo.',
  )
  return (
    <>
      <p className="text-muted-foreground">Đây là kèo của bạn.</p>
      <Confirm
        trigger="Hủy kèo…"
        title="Hủy kèo này?"
        description="Kèo sẽ không còn nhận người và không mở lại được. Hãy tự báo cho những người đã được nhận."
        pending={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      />
    </>
  )
}

function Confirm(props: {
  trigger: string
  title: string
  description: string
  pending: boolean
  onConfirm: () => void
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <PendingButton variant="outline" className="w-full text-destructive" pending={props.pending}>
          {props.trigger}
        </PendingButton>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          <AlertDialogDescription>{props.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Quay lại</AlertDialogCancel>
          <AlertDialogAction onClick={props.onConfirm}>{props.trigger.replace('…', '')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const statusLabels: Record<string, string> = { accepted: 'Đã nhận', rejected: 'Đã từ chối' }

function Requests({ listing, upcoming }: { listing: ListingDetail; upcoming: boolean }) {
  const requests = useJoinRequests(listing.id)
  const decide = useAction(({ request, verdict }: { request: JoinRequest; verdict: 'accept' | 'reject' }) => {
    const params = { path: { id: listing.id, request_id: request.id } }
    return unwrap(
      verdict === 'accept'
        ? api.POST('/api/listings/{id}/requests/{request_id}/accept', { params })
        : api.POST('/api/listings/{id}/requests/{request_id}/reject', { params }),
    )
  }, 'Đã lưu quyết định.')
  const full = listing.accepted >= listing.slots

  return (
    <section>
      <h2 className="display text-2xl">Người xin vào</h2>
      {requests.isError ? (
        <ErrorState error={requests.error} retry={() => void requests.refetch()} />
      ) : requests.data?.length === 0 ? (
        <p className="mt-3 text-muted-foreground">
          Chưa có ai. Gửi đường dẫn trang này cho bạn bè để rủ thêm người.
        </p>
      ) : (
        <ul className="mt-3 divide-y border-y">
          {requests.data?.map((request) => (
            <li key={request.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-semibold break-words">{request.playerName}</p>
                {request.message && (
                  <p className="mt-1 break-words text-muted-foreground">{request.message}</p>
                )}
              </div>
              {request.status === 'pending' && upcoming ? (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={decide.isPending}
                    aria-label={`Từ chối ${request.playerName}`}
                    onClick={() => decide.mutate({ request, verdict: 'reject' })}
                  >
                    Từ chối
                  </Button>
                  <Button
                    disabled={decide.isPending || full}
                    aria-label={`Nhận ${request.playerName}`}
                    onClick={() => decide.mutate({ request, verdict: 'accept' })}
                  >
                    Nhận
                  </Button>
                </div>
              ) : (
                <span className="text-sm font-semibold text-muted-foreground">
                  {statusLabels[request.status] ?? 'Chưa duyệt'}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
