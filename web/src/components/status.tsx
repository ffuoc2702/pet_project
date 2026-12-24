import {
  Ban,
  Check,
  CircleCheckBig,
  Clock,
  Hourglass,
  CalendarCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'

type Look = { label: string; icon: LucideIcon; className: string }

const quiet = 'bg-secondary text-muted-foreground'
const good = 'bg-success-soft text-success'
const bad = 'bg-destructive-soft text-destructive'
const waiting = 'bg-sun text-sun-foreground'

const listingLooks: Record<string, Look> = {
  open: { label: 'Đang nhận người', icon: Users, className: waiting },
  matched: { label: 'Đủ người, chờ xác nhận', icon: Hourglass, className: 'bg-secondary text-primary' },
  confirmed: { label: 'Đã xác nhận', icon: CalendarCheck, className: good },
  completed: { label: 'Đã hoàn tất', icon: CircleCheckBig, className: quiet },
  cancelled: { label: 'Đã hủy', icon: Ban, className: bad },
  expired: { label: 'Đã hết hạn', icon: Clock, className: quiet },
}

const requestLooks: Record<string, Look> = {
  pending: { label: 'Chờ duyệt', icon: Hourglass, className: waiting },
  accepted: { label: 'Đã có chỗ', icon: Check, className: good },
  rejected: { label: 'Bị từ chối', icon: Ban, className: bad },
  withdrawn: { label: 'Đã rút', icon: Clock, className: quiet },
  cancelled: { label: 'Kèo đã hủy', icon: Ban, className: bad },
  expired: { label: 'Đã hết hạn', icon: Clock, className: quiet },
}

export function Tag({ icon: Icon, className, children }: Omit<Look, 'label'> & { children: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 w-fit shrink-0 items-center gap-1.5 rounded-sm px-2 text-sm font-semibold whitespace-nowrap',
        className,
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  )
}

function StatusTag({
  looks,
  status,
  label,
  className,
}: {
  looks: Record<string, Look>
  status: string
  label?: string
  className?: string
}) {
  const look = looks[status]
  if (!look) return null
  return (
    <Tag icon={look.icon} className={cn(look.className, className)}>
      {label ?? look.label}
    </Tag>
  )
}

/** `label` thay chữ mặc định khi ngữ cảnh khác đi. `className` để đổi nền khi nhãn nằm trên mảng vàng. */
export function ListingStatus(props: { status: string; label?: string; className?: string }) {
  return <StatusTag looks={listingLooks} {...props} />
}

/** Chữ mặc định nói với người đã xin; chủ kèo xem thì truyền `label`, ví dụ "Đã nhận". */
export function RequestStatus(props: { status: string; label?: string }) {
  return <StatusTag looks={requestLooks} {...props} />
}
