import type { UseQueryResult } from '@tanstack/react-query'
import { Ban, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { NotFoundPage } from '@/app/not-found-page'
import { ConfirmAction } from '@/components/confirm-action'
import { DataTable, type Column } from '@/components/data-table'
import { PageHeader } from '@/components/page-header'
import { Pages } from '@/components/pages'
import { ErrorState, ListSkeleton } from '@/components/states'
import { ListingStatus, Tag } from '@/components/status'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Listing } from '@/lib/api'
import { formatDate, formatMoment } from '@/lib/format'
import { useSession } from '@/lib/session'
import {
  useAdminCancel,
  useAdminListings,
  useAdminUsers,
  useAudit,
  useSuspend,
  useUnsuspend,
  type AdminUser,
  type AuditEntry,
  type StatusFilter,
} from './queries'

/** Server kiểm quyền ở từng API; ở đây chỉ tránh cho người khác thấy một trang toàn lỗi. */
export function AdminPage() {
  const isAdmin = useSession((state) => state.user?.isAdmin)
  return isAdmin ? <Admin /> : <NotFoundPage />
}

type Params = Partial<Record<'tab' | 'q' | 'status' | 'host' | 'page', string>>

/** Tab, ô tìm, bộ lọc và số trang đều nằm trên URL. */
function useAdminUrl() {
  const [params, setParams] = useSearchParams()
  const next = (changes: Params) => {
    const merged = { ...Object.fromEntries(params), page: '', ...changes }
    return new URLSearchParams(Object.entries(merged).filter(([, value]) => value))
  }
  return {
    get: (name: keyof Params) => params.get(name) ?? undefined,
    page: Math.max(1, Number.parseInt(params.get('page') ?? '') || 1),
    change: (changes: Params) => setParams(next(changes)),
    link: (page: number) => `?${next({ page: String(page) })}`,
  }
}

function Admin() {
  const url = useAdminUrl()
  const [, setParams] = useSearchParams()
  const asked = url.get('tab')
  const tab = asked === 'listings' || asked === 'audit' ? asked : 'users'
  return (
    <div className="gutter">
      <title>Quản trị · Matching Sports</title>
      <PageHeader title="Quản trị" />
      <Tabs value={tab} onValueChange={(next) => setParams({ tab: next })}>
        <TabsList>
          <TabsTrigger value="users">Người dùng</TabsTrigger>
          <TabsTrigger value="listings">Kèo</TabsTrigger>
          <TabsTrigger value="audit">Nhật ký</TabsTrigger>
        </TabsList>
        <TabsContent value="users" className="pt-6">
          <Users />
        </TabsContent>
        <TabsContent value="listings" className="pt-6">
          <Listings />
        </TabsContent>
        <TabsContent value="audit" className="pt-6">
          <Audit />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function SearchForm({ label, children }: { label: string; children?: ReactNode }) {
  const url = useAdminUrl()
  const q = url.get('q') ?? ''
  return (
    <form
      role="search"
      className="mb-6 flex flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        url.change({ q: String(new FormData(event.currentTarget).get('q')).trim() })
      }}
    >
      {/* `key` để ô nhập theo URL khi bấm Back. */}
      <div className="flex w-full gap-2 sm:w-96">
        <Input
          key={q}
          name="q"
          type="search"
          aria-label={label}
          placeholder={label}
          defaultValue={q}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="outline">
          <Search aria-hidden="true" />
          Tìm
        </Button>
      </div>
      {children}
    </form>
  )
}

function Table<Row extends { id: string }>(props: {
  caption: string
  columns: Column<Row>[]
  result: UseQueryResult<{ items: Row[]; total: number; page: number; pageSize: number }>
  empty: string
}) {
  const { result } = props
  const url = useAdminUrl()
  if (result.isPending) return <ListSkeleton label="Đang tải" />
  if (result.isError) return <ErrorState error={result.error} retry={() => void result.refetch()} />
  const { items, total, page, pageSize } = result.data
  return (
    <div className={result.isPlaceholderData ? 'opacity-60' : undefined}>
      <p role="status" className="mb-3 text-sm text-muted-foreground">
        {total === 0 ? props.empty : `${total} kết quả`}
      </p>
      {items.length > 0 && (
        <DataTable caption={props.caption} columns={props.columns} rows={items} rowKey={(row) => row.id} />
      )}
      <Pages page={page} count={Math.ceil(total / pageSize)} link={url.link} />
    </div>
  )
}

function Users() {
  const url = useAdminUrl()
  const result = useAdminUsers({ q: url.get('q'), page: url.page })
  const columns: Column<AdminUser>[] = [
    {
      key: 'name',
      header: 'Tên',
      primary: true,
      cell: (user) => (
        <>
          <span className="wrap-anywhere">{user.displayName}</span>
          {user.suspendedReason && (
            <span className="block text-sm font-normal wrap-anywhere text-muted-foreground">
              Lý do khóa: {user.suspendedReason}
            </span>
          )}
        </>
      ),
    },
    { key: 'email', header: 'Email', cell: (user) => <span className="wrap-anywhere">{user.email}</span> },
    { key: 'joined', header: 'Tham gia', cell: (user) => formatDate(user.createdAt) },
    { key: 'status', header: 'Trạng thái', cell: (user) => <UserStatus user={user} /> },
    { key: 'actions', header: 'Thao tác', actions: true, cell: (user) => <UserActions user={user} /> },
  ]
  return (
    <>
      <SearchForm label="Tên hoặc email" />
      <Table caption="Người dùng" columns={columns} result={result} empty="Không có người dùng nào khớp." />
    </>
  )
}

function UserStatus({ user }: { user: AdminUser }) {
  if (user.suspendedAt) {
    return (
      <Tag icon={Ban} className="bg-destructive-soft text-destructive">
        Đang khóa
      </Tag>
    )
  }
  if (user.isAdmin) return 'Quản trị viên'
  return user.emailVerified ? 'Hoạt động' : 'Chưa xác minh email'
}

function UserActions({ user }: { user: AdminUser }) {
  const suspend = useSuspend()
  const unsuspend = useUnsuspend()
  const self = useSession((state) => state.user?.id === user.id)
  return (
    <span className="flex flex-wrap gap-2 md:flex-nowrap md:justify-end">
      <Button asChild variant="outline">
        <Link
          to={`?${new URLSearchParams({ tab: 'listings', host: user.id })}`}
          aria-label={`Xem kèo của ${user.displayName}`}
        >
          Xem kèo
        </Link>
      </Button>
      {user.suspendedAt ? (
        <ConfirmAction
          trigger={
            <Button variant="outline" aria-label={`Mở khóa ${user.displayName}`}>
              Mở khóa
            </Button>
          }
          title={`Mở khóa ${user.displayName}?`}
          description="Người này đăng nhập và dùng lại được ngay."
          confirmLabel="Mở khóa"
          onConfirm={() => unsuspend.mutateAsync({ id: user.id, reason: '' })}
        />
      ) : (
        !self && (
          <ConfirmAction
            trigger={
              <Button
                variant="outline"
                className="text-destructive"
                aria-label={`Khóa tài khoản ${user.displayName}`}
              >
                Khóa tài khoản
              </Button>
            }
            title={`Khóa ${user.displayName}?`}
            description="Người này bị đăng xuất và không đăng nhập được. Kèo của họ không tự hủy; mở Xem kèo để hủy từng kèo."
            confirmLabel="Khóa tài khoản"
            destructive
            reason={{ label: 'Lý do khóa', placeholder: 'Đăng kèo giả nhiều lần…' }}
            onConfirm={(reason) => suspend.mutateAsync({ id: user.id, reason })}
          />
        )
      )}
    </span>
  )
}

const statuses: Record<StatusFilter, string> = {
  open: 'Đang nhận người',
  matched: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
  expired: 'Đã hết hạn',
}
const isStatus = (value: string | undefined): value is StatusFilter =>
  value !== undefined && Object.hasOwn(statuses, value)
const cancellable = ['open', 'matched', 'confirmed']

function Listings() {
  const url = useAdminUrl()
  const asked = url.get('status')
  const status = isStatus(asked) ? asked : undefined
  const host = url.get('host')
  const result = useAdminListings({ q: url.get('q'), status, host, page: url.page })
  const columns: Column<Listing>[] = [
    {
      key: 'title',
      header: 'Tiêu đề',
      primary: true,
      cell: (listing) => (
        <Link
          to={`/listings/${listing.id}`}
          className="wrap-anywhere text-primary underline-offset-4 hover:underline"
        >
          {listing.title}
        </Link>
      ),
    },
    { key: 'host', header: 'Chủ kèo', cell: (listing) => listing.hostName },
    {
      key: 'time',
      header: 'Giờ chơi',
      cell: (listing) => <span className="whitespace-nowrap">{formatMoment(listing.startsAt)}</span>,
    },
    { key: 'status', header: 'Trạng thái', cell: (listing) => <ListingStatus status={listing.status} /> },
    {
      key: 'actions',
      header: 'Thao tác',
      actions: true,
      cell: (listing) => cancellable.includes(listing.status) && <CancelListing listing={listing} />,
    },
  ]
  return (
    <>
      <SearchForm label="Tiêu đề hoặc sân">
        <Select
          value={status ?? 'all'}
          onValueChange={(value) => url.change({ status: value === 'all' ? '' : value })}
        >
          <SelectTrigger aria-label="Trạng thái" className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi trạng thái</SelectItem>
            {Object.entries(statuses).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {host && (
          <Button type="button" variant="ghost" onClick={() => url.change({ host: '' })}>
            Bỏ lọc theo chủ kèo
          </Button>
        )}
      </SearchForm>
      <Table caption="Kèo" columns={columns} result={result} empty="Không có kèo nào khớp." />
    </>
  )
}

function CancelListing({ listing }: { listing: Listing }) {
  const cancel = useAdminCancel()
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" className="text-destructive" aria-label={`Hủy kèo ${listing.title}`}>
          Hủy kèo
        </Button>
      }
      title="Hủy kèo này?"
      description={`Chủ kèo ${listing.hostName} và những người đã xin vào được báo kèm lý do. Kèo không mở lại được.`}
      confirmLabel="Hủy kèo"
      destructive
      reason={{ label: 'Lý do hủy', placeholder: 'Nội dung không phù hợp…' }}
      onConfirm={(reason) => cancel.mutateAsync({ id: listing.id, reason })}
    />
  )
}

const actions: Record<string, string> = {
  suspend_user: 'Khóa tài khoản',
  unsuspend_user: 'Mở khóa tài khoản',
  cancel_listing: 'Hủy kèo',
  grant_admin: 'Cấp quyền quản trị',
  revoke_admin: 'Thu quyền quản trị',
}

const auditColumns: Column<AuditEntry>[] = [
  { key: 'action', header: 'Việc', primary: true, cell: (entry) => actions[entry.action] ?? entry.action },
  {
    key: 'target',
    header: 'Đối tượng',
    cell: (entry) => <span className="wrap-anywhere">{entry.listingTitle ?? entry.userName}</span>,
  },
  {
    key: 'reason',
    header: 'Lý do',
    cell: (entry) => <span className="wrap-anywhere">{entry.reason ?? 'Không ghi'}</span>,
  },
  { key: 'actor', header: 'Người thực hiện', cell: (entry) => entry.actorName ?? 'Từ máy chủ' },
  {
    key: 'time',
    header: 'Lúc',
    cell: (entry) => <span className="whitespace-nowrap">{formatMoment(entry.createdAt)}</span>,
  },
]

function Audit() {
  const result = useAudit(useAdminUrl().page)
  return (
    <Table caption="Nhật ký quản trị" columns={auditColumns} result={result} empty="Chưa có thao tác nào." />
  )
}
