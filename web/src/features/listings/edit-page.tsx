import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Notice } from '@/components/notice'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { api, unwrap, type ListingDetail } from '@/lib/api'
import { ListingForm } from './listing-form'
import { bodyOf, valuesOf } from './listing-values'
import { useJoinRequests, useListing } from './queries'

export function EditListingPage() {
  const { id = '' } = useParams()
  const listing = useListing(id)
  return (
    <div className="gutter">
      <title>Sửa kèo · Matching Sports</title>
      <PageHeader title="Sửa kèo" back={{ to: `/listings/${id}`, label: 'Về trang kèo' }} />
      {listing.isPending ? (
        <ListSkeleton label="Đang tải kèo" />
      ) : listing.isError ? (
        <ErrorState error={listing.error} retry={() => void listing.refetch()} />
      ) : listing.data.isHost && listing.data.status === 'open' && listing.data.accepted === 0 ? (
        <EditForm listing={listing.data} />
      ) : (
        <EmptyState
          title="Không sửa được kèo này"
          action={
            <Button asChild>
              <Link to={`/listings/${id}`}>Về trang kèo</Link>
            </Button>
          }
        >
          Chỉ chủ kèo sửa được, khi kèo còn mở và chưa nhận ai.
        </EmptyState>
      )}
    </div>
  )
}

function EditForm({ listing }: { listing: ListingDetail }) {
  const queries = useQueryClient()
  const navigate = useNavigate()
  const requests = useJoinRequests(listing.id, true)
  const waiting = requests.data?.filter((request) => request.status === 'pending').length ?? 0
  const [initial] = useState(() => valuesOf(listing))
  return (
    <ListingForm
      initial={initial}
      draftKey={listing.id}
      fixedFormat={`${listing.sportName} ${listing.formatName.toLowerCase()}`}
      submitLabel="Lưu thay đổi"
      notice={waiting > 0 && <Notice title={`${waiting} người đang chờ duyệt sẽ được báo về thay đổi.`} />}
      onSubmit={async (values) => {
        await unwrap(
          api.PATCH('/api/listings/{id}', {
            params: { path: { id: listing.id } },
            body: bodyOf(values),
          }),
        )
        toast.success('Đã lưu thay đổi.')
        void queries.invalidateQueries({ queryKey: ['listings'] })
        navigate(`/listings/${listing.id}`)
      }}
    />
  )
}
