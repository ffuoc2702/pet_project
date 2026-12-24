import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from 'cn'

/** Một thông báo. Có `to` thì cả hàng là đường dẫn; `onOpen` dùng để đánh dấu đã đọc. */
export function NotificationItem(props: {
  icon: LucideIcon
  title: string
  body?: string
  /** Chữ thời gian đã định dạng, ví dụ "5 phút trước". */
  time: string
  unread: boolean
  /** Việc xấu với người nhận: kèo bị hủy, có người báo không tới. */
  urgent?: boolean
  to?: string
  onOpen?: () => void
}) {
  const { icon: Icon } = props
  const content = (
    <>
      <span
        className={cn(
          'mt-0.5 grid size-10 shrink-0 place-items-center rounded-md [&>svg]:size-5',
          props.urgent
            ? 'bg-destructive-soft text-destructive'
            : props.unread
              ? 'bg-sun text-sun-foreground'
              : 'bg-secondary text-muted-foreground',
        )}
      >
        <Icon aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block leading-snug break-words', props.unread && 'font-semibold')}>
          {props.unread && <span className="sr-only">Chưa đọc: </span>}
          {props.title}
        </span>
        {props.body && (
          <span className="mt-0.5 block text-sm break-words text-muted-foreground">{props.body}</span>
        )}
        <span className="mt-1 block text-sm text-muted-foreground">{props.time}</span>
      </span>
      {props.unread && (
        <span
          className="mt-2 size-2.5 shrink-0 rounded-full bg-signal dark:bg-destructive"
          aria-hidden="true"
        />
      )}
    </>
  )
  const className =
    'flex w-full gap-3 rounded-lg px-3 py-4 text-left transition-colors outline-none sm:px-4 hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring'
  return (
    <li>
      {props.to ? (
        <Link to={props.to} onClick={props.onOpen} className={className}>
          {content}
        </Link>
      ) : (
        <button type="button" onClick={props.onOpen} className={className}>
          {content}
        </button>
      )}
    </li>
  )
}
