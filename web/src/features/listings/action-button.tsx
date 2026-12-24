import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type ComponentProps } from 'react'
import { Link, useLocation } from 'react-router'
import { toast } from 'sonner'
import { ConfirmAction } from '@/components/confirm-action'
import { Field, PendingButton } from '@/components/form'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { api, messageOf, unwrap, type ListingDetail } from '@/lib/api'
import { useWideScreen } from '@/lib/use-media'
import type { ActionId } from './actions'

/** Mọi thao tác trên kèo đều có thể đổi số chỗ, nên làm mới toàn bộ dữ liệu kèo. */
export function useListingAction<T = void>(action: (input: T) => Promise<unknown>, success: string) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: action,
    onSuccess: () => toast.success(success),
    onError: (error) => toast.error(messageOf(error)),
    // Thất bại thường do người khác vừa thay đổi, nên cũng phải tải lại.
    onSettled: () => queries.invalidateQueries({ queryKey: ['listings'] }),
  })
}

type ButtonLook = Pick<ComponentProps<typeof Button>, 'variant' | 'className'>
type Props = { listing: ListingDetail } & ButtonLook

export function ActionButton({ action, listing, ...look }: Props & { action: ActionId }) {
  const location = useLocation()
  switch (action) {
    case 'login':
      return (
        <Button asChild {...look}>
          <Link to="/login" state={{ from: location.pathname }}>
            Đăng nhập để xin vào kèo
          </Link>
        </Button>
      )
    case 'createNew':
      return (
        <Button asChild {...look}>
          <Link to="/listings/new">Tạo kèo mới</Link>
        </Button>
      )
    case 'edit':
      return (
        <Button asChild {...look}>
          <Link to={`/listings/${listing.id}/edit`}>Sửa kèo</Link>
        </Button>
      )
    case 'join':
      return <Join listing={listing} {...look} />
    case 'withdraw':
      return <Withdraw listing={listing} {...look} />
    case 'report':
      return <ReportAbsence listing={listing} {...look} />
    case 'confirm':
    case 'confirmPartial':
      return <ConfirmMatch listing={listing} partial={action === 'confirmPartial'} {...look} />
    case 'complete':
      return <Complete listing={listing} {...look} />
    case 'cancel':
      return <Cancel listing={listing} {...look} />
  }
}

const pathOf = (listing: ListingDetail) => ({ params: { path: { id: listing.id } } })

function Join({ listing, ...look }: Props) {
  const wide = useWideScreen()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const join = useListingAction(
    () => unwrap(api.POST('/api/listings/{id}/requests', { ...pathOf(listing), body: { message } })),
    'Đã gửi yêu cầu. Chờ chủ kèo duyệt nhé.',
  )
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button {...look}>Xin vào kèo</Button>
      </SheetTrigger>
      <SheetContent side={wide ? 'right' : 'bottom'}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            join.mutate(undefined, { onSuccess: () => setOpen(false) })
          }}
        >
          <SheetHeader className="pr-14">
            <SheetTitle>Xin vào kèo</SheetTitle>
            <SheetDescription className="break-words">{listing.title}</SheetDescription>
          </SheetHeader>
          <div className="px-4">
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
          </div>
          <SheetFooter>
            <PendingButton type="submit" pending={join.isPending}>
              Gửi yêu cầu
            </PendingButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function Withdraw({ listing, ...look }: Props) {
  const accepted = listing.myRequest === 'accepted'
  const withdraw = useListingAction(
    () => unwrap(api.POST('/api/listings/{id}/requests/withdraw', { ...pathOf(listing), body: {} })),
    accepted ? 'Đã rút khỏi kèo.' : 'Đã rút yêu cầu.',
  )
  const label = accepted ? 'Rút khỏi kèo' : 'Rút yêu cầu'
  return (
    <ConfirmAction
      trigger={<Button {...look}>{label}</Button>}
      title={`${label} này?`}
      description={
        accepted ? 'Chỗ của bạn sẽ được mở lại cho người khác.' : 'Bạn vẫn có thể xin lại khi kèo còn chỗ.'
      }
      confirmLabel={label}
      destructive
      onConfirm={() => withdraw.mutateAsync()}
    />
  )
}

function ReportAbsence({ listing, ...look }: Props) {
  const report = useListingAction(
    (reason: string) =>
      unwrap(api.POST('/api/listings/{id}/requests/withdraw', { ...pathOf(listing), body: { reason } })),
    'Đã báo cho chủ kèo.',
  )
  return (
    <ConfirmAction
      trigger={<Button {...look}>Báo không tới được</Button>}
      title="Báo không tới được?"
      description="Chủ kèo được báo ngay. Bạn sẽ không còn xem được liên hệ và không lấy lại được chỗ này."
      confirmLabel="Báo không tới được"
      destructive
      reason={{ label: 'Lý do', placeholder: 'Mình bị đau chân…' }}
      onConfirm={(reason) => report.mutateAsync(reason)}
    />
  )
}

function ConfirmMatch({ listing, partial, ...look }: Props & { partial: boolean }) {
  const confirm = useListingAction(
    () =>
      unwrap(
        api.POST('/api/listings/{id}/confirm', { ...pathOf(listing), body: { closeRemaining: partial } }),
      ),
    'Đã xác nhận trận.',
  )
  return (
    <ConfirmAction
      trigger={
        <Button {...look}>
          {partial ? `Xác nhận với ${listing.accepted} người hiện có` : 'Xác nhận trận'}
        </Button>
      }
      title={`Xác nhận trận với ${listing.accepted} người?`}
      description={`${partial ? 'Kèo ngừng nhận người. ' : ''}Người trong trận sẽ thấy cách liên hệ của bạn. Các yêu cầu chưa duyệt sẽ được đóng.`}
      confirmLabel="Xác nhận trận"
      onConfirm={() => confirm.mutateAsync()}
    />
  )
}

function Complete({ listing, ...look }: Props) {
  const complete = useListingAction(
    () => unwrap(api.POST('/api/listings/{id}/complete', pathOf(listing))),
    'Đã hoàn tất trận.',
  )
  return (
    <PendingButton {...look} pending={complete.isPending} onClick={() => complete.mutate()}>
      Hoàn tất trận
    </PendingButton>
  )
}

function Cancel({ listing, ...look }: Props) {
  const cancel = useListingAction(
    (reason: string) =>
      unwrap(api.POST('/api/listings/{id}/cancel', { ...pathOf(listing), body: { reason } })),
    'Đã hủy kèo.',
  )
  return (
    <ConfirmAction
      trigger={
        <Button {...look} className={`${look.className ?? ''} text-destructive`}>
          Hủy kèo
        </Button>
      }
      title="Hủy kèo này?"
      description="Kèo không mở lại được. Những người đã xin vào sẽ được báo kèm lý do."
      confirmLabel="Hủy kèo"
      destructive
      reason={{ label: 'Lý do hủy', placeholder: 'Sân bị trùng lịch…' }}
      onConfirm={(reason) => cancel.mutateAsync(reason)}
    />
  )
}
