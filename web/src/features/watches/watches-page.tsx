import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmAction } from '@/components/confirm-action'
import { PageHeader, SidePage } from '@/components/page-header'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { readFilters } from '@/features/listings/filters'
import { api, unwrap } from '@/lib/api'
import { formatDistance } from '@/lib/format'
import { useWideScreen } from '@/lib/use-media'
import {
  useDeleteWatch,
  useRefreshWatches,
  useToggleWatch,
  useWatches,
  WATCH_LIMIT,
  type Watch,
} from './queries'
import { WatchForm } from './watch-form'
import { valuesFromSearch, valuesFromWatch, watchBody, type WatchValues } from './watch-values'

const NEAR_LIMIT = WATCH_LIMIT - 2
const nameOf = (watch: Watch) => [watch.sportName, watch.formatName?.toLowerCase()].filter(Boolean).join(' ')
/** "2026-12-25" thành "25/12"; ngày trơn nên không đi qua múi giờ. */
const shortDate = (date: string) => date.split('-').slice(1).map(Number).toReversed().join('/')

/** `?new` mở form tạo, kèm bộ lọc của trang tìm kèo nếu có; `?edit=id` mở form sửa. */
export function WatchesPage() {
  const watches = useWatches()
  const [params, setParams] = useSearchParams()
  const close = () => setParams({}, { replace: true })
  const active = watches.data?.filter((watch) => watch.status === 'active').length ?? 0
  const editing = watches.data?.find((watch) => watch.id === params.get('edit'))
  const create = (
    <Button asChild>
      <Link to="?new=1">
        <Plus aria-hidden="true" />
        Thêm theo dõi
      </Link>
    </Button>
  )
  return (
    <>
      <title>Theo dõi · Matching Sports</title>
      <SidePage
        header={
          <PageHeader
            title="Theo dõi"
            intro={
              active >= NEAR_LIMIT
                ? `Đang bật ${active}/${WATCH_LIMIT} theo dõi.`
                : 'Có kèo mới hợp ý thì bạn được báo ngay.'
            }
            action={watches.data && watches.data.length > 0 && create}
          />
        }
      >
        {watches.isPending ? (
          <ListSkeleton label="Đang tải theo dõi" />
        ) : watches.isError ? (
          <ErrorState error={watches.error} retry={() => void watches.refetch()} />
        ) : watches.data.length === 0 ? (
          <EmptyState title="Chưa theo dõi gì" action={create}>
            Chọn môn, khu vực và ngày. Khi có người đăng kèo khớp, bạn sẽ nhận thông báo.
          </EmptyState>
        ) : (
          <Groups watches={watches.data} />
        )}
      </SidePage>
      {params.has('new') && <CreateDialog params={params} onClose={close} />}
      {editing && <EditDialog key={editing.id} watch={editing} onClose={close} />}
    </>
  )
}

function Groups({ watches }: { watches: Watch[] }) {
  const current = watches.filter((watch) => watch.status !== 'expired')
  const expired = watches.filter((watch) => watch.status === 'expired')
  const rows = (items: Watch[]) => (
    <ul className="divide-y">
      {items.map((watch) => (
        <Row key={watch.id} watch={watch} />
      ))}
    </ul>
  )
  return (
    <div className="space-y-10">
      {current.length > 0 && rows(current)}
      {expired.length > 0 && (
        <section>
          <h2 className="display border-b-2 border-foreground pb-2 text-2xl">Đã hết hạn</h2>
          {rows(expired)}
        </section>
      )}
    </div>
  )
}

function Row({ watch }: { watch: Watch }) {
  const toggle = useToggleWatch()
  const remove = useDeleteWatch()
  const name = nameOf(watch)
  const expired = watch.status === 'expired'
  const on = toggle.isPending ? toggle.variables.on : watch.status === 'active'
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
      <div className="min-w-0 flex-1 basis-full sm:basis-40">
        <p className="text-lg font-semibold">{name}</p>
        <p className="wrap-anywhere">
          Trong {formatDistance(watch.radius)} quanh {watch.placeName ?? 'vị trí đã chọn'}
        </p>
        <p className="text-sm text-muted-foreground">
          {watch.fromDate === watch.toDate
            ? shortDate(watch.fromDate)
            : `${shortDate(watch.fromDate)} đến ${shortDate(watch.toDate)}`}
          {watch.email && ' · Gửi cả email'}
          {watch.status === 'paused' && ' · Đang tạm dừng'}
        </p>
      </div>
      <div className="flex items-center gap-1">
        {expired ? (
          <Button asChild variant="outline">
            <Link to={`?edit=${watch.id}`} aria-label={`Đặt lại ngày cho ${name}`}>
              Đặt lại ngày
            </Link>
          </Button>
        ) : (
          <>
            <label className="grid size-11 cursor-pointer place-items-center">
              <Switch
                aria-label={`Nhận thông báo ${name}`}
                checked={on}
                disabled={toggle.isPending}
                onCheckedChange={(next) => toggle.mutate({ id: watch.id, on: next })}
              />
            </label>
            <Button asChild variant="ghost" size="icon">
              <Link to={`?edit=${watch.id}`} aria-label={`Sửa theo dõi ${name}`}>
                <Pencil aria-hidden="true" />
              </Link>
            </Button>
          </>
        )}
        <ConfirmAction
          trigger={
            <Button variant="ghost" size="icon" aria-label={`Xóa theo dõi ${name}`}>
              <Trash2 aria-hidden="true" />
            </Button>
          }
          title="Xóa theo dõi này?"
          description={`Bạn sẽ không được báo về kèo ${name} ở khu vực này nữa.`}
          confirmLabel="Xóa theo dõi"
          destructive
          onConfirm={() => remove.mutateAsync(watch.id)}
        />
      </div>
    </li>
  )
}

type DialogProps = { onClose: () => void }

function CreateDialog({ params, onClose }: DialogProps & { params: URLSearchParams }) {
  const [initial] = useState(() => valuesFromSearch(readFilters(params), new Date()))
  const refresh = useRefreshWatches()
  async function create(values: WatchValues) {
    await unwrap(api.POST('/api/watches', { body: watchBody(values) }))
    toast.success('Đã bật theo dõi.')
    void refresh()
    onClose()
  }
  return (
    <FormDialog title="Thêm theo dõi" onClose={onClose}>
      <WatchForm initial={initial} submitLabel="Bật theo dõi" onSubmit={create} />
    </FormDialog>
  )
}

function EditDialog({ watch, onClose }: DialogProps & { watch: Watch }) {
  const [initial] = useState(() => valuesFromWatch(watch, new Date()))
  const refresh = useRefreshWatches()
  async function save(values: WatchValues) {
    await unwrap(
      api.PATCH('/api/watches/{id}', { params: { path: { id: watch.id } }, body: watchBody(values) }),
    )
    // Server để theo dõi hết hạn ở trạng thái tạm dừng sau khi sửa ngày.
    toast.success(
      watch.status === 'expired' ? 'Đã đặt lại ngày. Bật công tắc để nhận thông báo.' : 'Đã lưu theo dõi.',
    )
    void refresh()
    onClose()
  }
  return (
    <FormDialog title="Sửa theo dõi" onClose={onClose}>
      <WatchForm initial={initial} submitLabel="Lưu" onSubmit={save} />
    </FormDialog>
  )
}

/** Điện thoại kéo lên từ đáy, máy tính là hộp thoại giữa màn hình. */
function FormDialog({ title, onClose, children }: DialogProps & { title: string; children: ReactNode }) {
  const wide = useWideScreen()
  const change = (open: boolean) => !open && onClose()
  const note = 'Bạn được báo khi có kèo khớp môn, khu vực và ngày.'
  if (wide) {
    return (
      <Dialog open onOpenChange={change}>
        <DialogContent className="max-h-[calc(100dvh-3rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{note}</DialogDescription>
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Sheet open onOpenChange={change}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{note}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
