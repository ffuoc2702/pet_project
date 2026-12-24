import { LoaderCircle } from 'lucide-react'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { Button } from './ui/button'
import { Label } from './ui/label'

type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }

/** Nhãn, ô nhập, gợi ý và lỗi nằm sát nhau, nối với nhau cho trình đọc màn hình. */
export function Field(props: {
  label: string
  hint?: string
  error?: string
  className?: string
  children: (control: ControlProps) => ReactNode
}) {
  const id = useId()
  const note = props.error ?? props.hint
  return (
    <div className={props.className}>
      <Label htmlFor={id} className="mb-2">
        {props.label}
      </Label>
      {props.children({
        id,
        'aria-invalid': Boolean(props.error),
        'aria-describedby': note ? `${id}-note` : undefined,
      })}
      {note && (
        <p
          id={`${id}-note`}
          className={`mt-1.5 text-sm ${props.error ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {note}
        </p>
      )}
    </div>
  )
}

export function FormError({ message }: { message?: string }) {
  return (
    <div role="alert">
      {message && (
        <p className="rounded-md border border-destructive/40 bg-destructive/8 px-3 py-2.5 text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  )
}

/** Nút giữ nguyên chữ khi đang gửi để bố cục không nhảy. */
export function PendingButton({
  pending,
  children,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean }) {
  return (
    <Button {...props} disabled={pending || props.disabled} aria-busy={pending}>
      {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
      {children}
    </Button>
  )
}
