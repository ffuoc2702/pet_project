import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { messageOf } from '@/lib/api'
import { Jersey } from './jersey'
import { Button } from './ui/button'
import { Skeleton } from './ui/skeleton'

export function EmptyState(props: {
  title: string
  children: ReactNode
  action?: ReactNode
  /** `h1` khi trạng thái này là toàn bộ trang, ví dụ trang 404. */
  heading?: 'h1' | 'h2'
}) {
  const { heading: Heading = 'h2' } = props
  return (
    <div className="sign flex flex-col items-center gap-3 px-7 py-14 text-center">
      <span className="flex text-field-title" aria-hidden="true">
        <Jersey filled={false} className="size-10" />
        <Jersey filled={false} className="size-10" />
        <Jersey filled={false} className="size-10" />
      </span>
      <Heading className="display text-3xl text-field-title">{props.title}</Heading>
      <p className="max-w-md text-balance">{props.children}</p>
      {props.action && <div className="mt-2">{props.action}</div>}
    </div>
  )
}

export function ErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-lg bg-destructive-soft p-5">
      <p className="flex gap-3 font-medium">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        {messageOf(error)}
      </p>
      <Button variant="outline" onClick={retry}>
        Thử lại
      </Button>
    </div>
  )
}

/** Khung chờ cho danh sách người, đội, thông báo. Hàng kèo dùng `RowSkeletons`. */
export function ListSkeleton({ rows = 4, label = 'Đang tải' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="divide-y">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 py-4">
          <Skeleton className="size-11 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  )
}
