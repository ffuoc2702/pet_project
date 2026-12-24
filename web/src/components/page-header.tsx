import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

/** Trang chỉ có một cột nội dung hẹp: máy tính để tiêu đề ở cột trái, không bỏ trống nửa màn hình. */
export function SidePage({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className="gutter lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-x-12">
      <div className="lg:sticky lg:top-0 lg:h-fit">{header}</div>
      <div className="min-w-0 lg:pt-10">{children}</div>
    </div>
  )
}

/** Đầu trang làm việc. Đặt trực tiếp trong khung `gutter` của trang. */
export function PageHeader(props: {
  title: string
  intro?: ReactNode
  back?: { to: string; label: string }
  /** Nút chính của trang. */
  action?: ReactNode
}) {
  return (
    <header className="pt-6 pb-6 sm:pt-10">
      {props.back && (
        <Link
          to={props.back.to}
          className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          {props.back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="display text-4xl break-words text-field-title">{props.title}</h1>
          {props.intro && <p className="mt-2 max-w-prose text-muted-foreground">{props.intro}</p>}
        </div>
        {props.action}
      </div>
    </header>
  )
}
