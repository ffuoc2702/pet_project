import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { EmptyState, ErrorState } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Listing } from '@/lib/api'
import { formatDay } from '@/lib/format'
import { ListingRow, RowSkeletons } from './listing-row'
import { useMyListings } from './queries'

const requestLabels: Record<string, string> = {
  pending: 'Chờ duyệt',
  accepted: 'Đã có chỗ',
  rejected: 'Bị từ chối',
  withdrawn: 'Đã rút',
}

export function MyListingsPage() {
  const mine = useMyListings()
  return (
    <div className="gutter py-10">
      <title>Kèo của tôi · Matching Sports</title>
      <h1 className="display text-4xl text-field-title">Kèo của tôi</h1>
      <div className="mt-8">
        {mine.isPending ? (
          <RowSkeletons />
        ) : mine.isError ? (
          <ErrorState error={mine.error} retry={() => void mine.refetch()} />
        ) : mine.data.hosting.length + mine.data.joined.length === 0 ? (
          <EmptyState
            title="Bạn chưa có kèo nào"
            action={
              <Button asChild>
                <Link to="/">Tìm kèo</Link>
              </Button>
            }
          >
            Kèo bạn tạo hoặc xin vào sẽ nằm ở đây.
          </EmptyState>
        ) : (
          <>
            <Group title="Tham gia" empty="Bạn chưa xin vào kèo nào.">
              {mine.data.joined.map((item) => (
                <Row key={item.id} listing={item} label={requestLabels[item.requestStatus]} />
              ))}
            </Group>
            <Group title="Tôi tổ chức" empty="Bạn chưa tạo kèo nào.">
              {mine.data.hosting.map((item) => (
                <Row key={item.id} listing={item} />
              ))}
            </Group>
          </>
        )}
      </div>
    </div>
  )
}

function Group({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="mb-12">
      <h2 className="display border-b-2 border-foreground pb-2 text-2xl">{title}</h2>
      {children.length > 0 ? (
        <ul className="-mx-3 divide-y sm:-mx-4">{children}</ul>
      ) : (
        <p className="py-6 text-muted-foreground">{empty}</p>
      )}
    </section>
  )
}

function Row({ listing, label }: { listing: Listing; label?: string }) {
  return (
    <ListingRow
      listing={listing}
      badge={
        <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground sm:justify-end">
          {listing.cancelled ? (
            <Badge variant="destructive">Đã hủy</Badge>
          ) : (
            label && <Badge variant="secondary">{label}</Badge>
          )}
          {formatDay(listing.startsAt)}
        </span>
      }
    />
  )
}
