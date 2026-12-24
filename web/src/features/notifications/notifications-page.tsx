import {
  Ban,
  Bell,
  BellRing,
  CalendarCheck,
  Check,
  Clock,
  Pencil,
  Trophy,
  UserMinus,
  UserPlus,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { PendingButton } from '@/components/form'
import { NotificationItem } from '@/components/notification-item'
import { PageHeader, SidePage } from '@/components/page-header'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { formatAgo, startOfDay } from '@/lib/format'
import { useNow } from '@/lib/use-now'
import {
  useNotifications,
  useReadAll,
  useReadNotification,
  useUnreadCount,
  type Notification,
} from './queries'

/** Loại chưa có ở đây (server thêm sau) vẫn hiện được với icon chuông. */
const icons: Record<string, LucideIcon> = {
  request_received: UserPlus,
  request_withdrawn: UserMinus,
  player_left: UserMinus,
  player_cannot_come: UserMinus,
  request_accepted: Check,
  request_rejected: X,
  request_closed: X,
  listing_full: UsersRound,
  listing_edited: Pencil,
  match_confirmed: CalendarCheck,
  match_completed: Trophy,
  match_reminder: Clock,
  confirm_reminder: Clock,
  finish_reminder: Clock,
  listing_cancelled: Ban,
  cancelled_by_admin: Ban,
  listing_expired: Ban,
  watch_match: BellRing,
}
const urgent = new Set(['listing_cancelled', 'cancelled_by_admin', 'player_cannot_come', 'listing_expired'])

export function NotificationsPage() {
  const list = useNotifications()
  const unread = useUnreadCount()
  const readAll = useReadAll()
  return (
    <>
      <title>Thông báo · Matching Sports</title>
      <SidePage
        header={
          <PageHeader
            title="Thông báo"
            action={
              unread > 0 && (
                <Button variant="outline" onClick={() => readAll.mutate()}>
                  Đọc tất cả
                </Button>
              )
            }
          />
        }
      >
        {list.isPending ? (
          <ListSkeleton label="Đang tải thông báo" />
        ) : list.data === undefined ? (
          <ErrorState error={list.error} retry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <EmptyState title="Chưa có thông báo nào">
            Khi có người xin vào kèo hoặc kèo của bạn thay đổi, bạn sẽ thấy ở đây.
          </EmptyState>
        ) : (
          <>
            <Groups items={list.data} />
            {list.hasNextPage && (
              <PendingButton
                variant="outline"
                className="mt-6 w-full"
                pending={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
              >
                Xem cũ hơn
              </PendingButton>
            )}
          </>
        )}
      </SidePage>
    </>
  )
}

function Groups({ items }: { items: Notification[] }) {
  const now = useNow()
  const read = useReadNotification()
  const today = startOfDay(now)
  const yesterday = startOfDay(now, -1)
  const groups = Object.groupBy(items, ({ createdAt }) => {
    const at = new Date(createdAt)
    if (at >= today) return 'Hôm nay'
    return at >= yesterday ? 'Hôm qua' : 'Trước đó'
  })
  return (
    <div className="space-y-8">
      {Object.entries(groups).map(([title, group]) => (
        <section key={title}>
          <h2 className="border-b-2 border-foreground pb-2 text-lg font-bold">{title}</h2>
          <ul className="-mx-3 divide-y sm:-mx-4">
            {group.map((item) => (
              <NotificationItem
                key={item.id}
                icon={icons[item.kind] ?? Bell}
                title={item.title}
                body={item.body}
                time={formatAgo(item.createdAt, now)}
                unread={!item.readAt}
                urgent={urgent.has(item.kind)}
                to={item.listingId ? `/listings/${item.listingId}` : undefined}
                onOpen={() => !item.readAt && read.mutate(item.id)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
