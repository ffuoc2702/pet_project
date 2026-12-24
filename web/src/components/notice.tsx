import { CircleCheckBig, Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from 'cn'

const tones = {
  info: { icon: Info, className: 'bg-secondary', iconClass: 'text-primary' },
  success: { icon: CircleCheckBig, className: 'bg-success-soft', iconClass: 'text-success' },
  warning: { icon: TriangleAlert, className: 'bg-destructive-soft', iconClass: 'text-destructive' },
}

/** Điều người dùng cần biết ngay tại chỗ, kèm việc làm tiếp nếu có. */
export function Notice(props: {
  tone?: keyof typeof tones
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  const { icon: Icon, className, iconClass } = tones[props.tone ?? 'info']
  return (
    <div className={cn('flex gap-3 rounded-lg p-4', className)}>
      <Icon className={cn('mt-0.5 size-5 shrink-0', iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{props.title}</p>
        {props.children && <div className="mt-1 text-sm break-words">{props.children}</div>}
        {props.action && <div className="mt-3">{props.action}</div>}
      </div>
    </div>
  )
}
