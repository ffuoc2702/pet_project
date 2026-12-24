import { useState, type ReactNode } from 'react'
import { Field, PendingButton } from './form'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './ui/alert-dialog'
import { Textarea } from './ui/textarea'

/**
 * Hỏi lại trước hành động khó hoàn tác. `onConfirm` trả Promise (dùng `mutateAsync`): thành công thì đóng,
 * thất bại thì giữ hộp thoại và lý do đã nhập. Nơi gọi tự báo lỗi, thường bằng toast trong `onError`.
 */
export function ConfirmAction(props: {
  /** Nút mở hộp thoại. */
  trigger: ReactNode
  title: string
  description: ReactNode
  /** Động từ cụ thể, ví dụ "Hủy kèo", không dùng "Đồng ý". */
  confirmLabel: string
  destructive?: boolean
  /** Có thì bắt buộc nhập lý do. */
  reason?: { label: string; placeholder?: string; maxLength?: number }
  onConfirm: (reason: string) => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const [pending, setPending] = useState(false)

  function change(next: boolean) {
    if (pending) return
    setOpen(next)
    if (!next) {
      setReason('')
      setMissing(false)
    }
  }

  async function confirm() {
    const text = reason.trim()
    if (props.reason && !text) {
      setMissing(true)
      return
    }
    setPending(true)
    try {
      await props.onConfirm(text)
      setOpen(false)
      setReason('')
    } catch {
      // Nơi gọi đã báo lỗi; giữ hộp thoại để người dùng thử lại.
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={change}>
      <AlertDialogTrigger asChild>{props.trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            // Hộp thoại nằm trong portal nhưng sự kiện React vẫn nổi lên form bên ngoài.
            event.stopPropagation()
            void confirm()
          }}
        >
          <AlertDialogHeader className="place-items-start text-left">
            <AlertDialogTitle>{props.title}</AlertDialogTitle>
            <AlertDialogDescription className="text-base">{props.description}</AlertDialogDescription>
          </AlertDialogHeader>
          {props.reason && (
            <Field label={props.reason.label} error={missing ? 'Hãy ghi lý do.' : undefined}>
              {(control) => (
                <Textarea
                  {...control}
                  value={reason}
                  maxLength={props.reason?.maxLength ?? 300}
                  placeholder={props.reason?.placeholder}
                  onChange={(event) => {
                    setReason(event.target.value)
                    setMissing(false)
                  }}
                />
              )}
            </Field>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Quay lại</AlertDialogCancel>
            <PendingButton
              type="submit"
              pending={pending}
              variant={props.destructive ? 'destructive' : 'default'}
            >
              {props.confirmLabel}
            </PendingButton>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
