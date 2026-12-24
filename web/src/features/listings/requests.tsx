import { useRef } from 'react'
import { PlayerCard } from '@/components/player'
import { ErrorState, ListSkeleton } from '@/components/states'
import { RequestStatus } from '@/components/status'
import { Button } from '@/components/ui/button'
import { api, unwrap, type JoinRequest, type ListingDetail } from '@/lib/api'
import { useListingAction } from './action-button'
import type { useJoinRequests } from './queries'

/** Nhãn nói với chủ kèo, khác nhãn mặc định nói với người xin. */
const hostLabels: Partial<Record<JoinRequest['status'], string>> = {
  accepted: 'Đã nhận',
  rejected: 'Đã từ chối',
}

type Props = { listing: ListingDetail; requests: ReturnType<typeof useJoinRequests>; now: Date }

export function Requests({ listing, requests, now }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const decide = useListingAction(
    ({ request, verdict }: { request: JoinRequest; verdict: 'accept' | 'reject' }) => {
      const params = { path: { id: listing.id, request_id: request.id } }
      return unwrap(
        verdict === 'accept'
          ? api.POST('/api/listings/{id}/requests/{request_id}/accept', { params })
          : api.POST('/api/listings/{id}/requests/{request_id}/reject', { params }),
      )
    },
    'Đã lưu quyết định.',
  )
  // Nút vừa bấm sẽ biến mất; đưa focus về đầu danh sách để người dùng bàn phím không bị ném về đầu trang.
  const run = (request: JoinRequest, verdict: 'accept' | 'reject') => {
    if (decide.isPending) return
    decide.mutate({ request, verdict }, { onSuccess: () => heading.current?.focus() })
  }
  const undecided =
    (listing.status === 'open' || listing.status === 'matched') && new Date(listing.startsAt) > now
  const waitingFirst = requests.data?.toSorted(
    (a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'),
  )

  return (
    <section>
      <h2
        ref={heading}
        tabIndex={-1}
        className="display border-b-2 border-foreground pb-2 text-2xl outline-none"
      >
        Người xin vào
      </h2>
      {requests.isPending ? (
        <ListSkeleton rows={2} label="Đang tải người xin vào" />
      ) : requests.isError ? (
        <ErrorState error={requests.error} retry={() => void requests.refetch()} />
      ) : requests.data.length === 0 ? (
        <p className="mt-3 text-muted-foreground">Chưa có ai. Chia sẻ kèo cho bạn bè để rủ thêm người.</p>
      ) : (
        <ul className="divide-y">
          {waitingFirst?.map((request) => (
            <PlayerCard key={request.id} as="li" name={request.playerName} detail={request.message}>
              {request.status === 'pending' && undecided ? (
                <>
                  {/* Khi đang gửi chỉ dùng aria-disabled, vì `disabled` làm mất focus. */}
                  <Button
                    variant="outline"
                    aria-disabled={decide.isPending}
                    aria-label={`Từ chối ${request.playerName}`}
                    onClick={() => run(request, 'reject')}
                  >
                    Từ chối
                  </Button>
                  <Button
                    disabled={listing.status !== 'open'}
                    aria-disabled={decide.isPending}
                    aria-label={`Nhận ${request.playerName}`}
                    onClick={() => run(request, 'accept')}
                  >
                    Nhận
                  </Button>
                </>
              ) : (
                <RequestStatus
                  status={request.status}
                  label={request.lateWithdrawnAt ? 'Báo không tới' : hostLabels[request.status]}
                />
              )}
            </PlayerCard>
          ))}
        </ul>
      )}
    </section>
  )
}
