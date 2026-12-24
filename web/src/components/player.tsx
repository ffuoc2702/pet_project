import type { ReactNode } from 'react'
import { cn } from 'cn'
import { JERSEY } from './jersey'

/** Chữ cái đầu của tên gọi, là từ cuối trong tên tiếng Việt. */
const initialOf = (name: string) => (name.trim().split(/\s+/).at(-1)?.[0] ?? '?').toLocaleUpperCase('vi')

/** Áo đấu mang chữ cái đầu, thay cho ảnh đại diện. */
export function PlayerJersey({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-11 shrink-0 text-primary', className)} aria-hidden="true">
      <path d={JERSEY} fill="currentColor" stroke="currentColor" strokeLinejoin="round" />
      <text
        x="12"
        y="17"
        textAnchor="middle"
        fontSize="8.500"
        className="fill-primary-foreground font-sans font-bold"
      >
        {initialOf(name)}
      </text>
    </svg>
  )
}

/** Một người: áo, tên, vai trò, ghi chú và hành động. `as="li"` khi nằm trong danh sách. */
export function PlayerCard(props: {
  name: string
  /** Vai trò ngắn, ví dụ "Chủ kèo". */
  role?: string
  detail?: ReactNode
  /** Nhãn trạng thái hoặc các nút. */
  children?: ReactNode
  as?: 'div' | 'li'
}) {
  const { as: Root = 'div' } = props
  return (
    <Root className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
      <span className="flex min-w-0 flex-1 basis-56 items-start gap-3">
        <PlayerJersey name={props.name} />
        <span className="min-w-0 self-center">
          <span className="block leading-snug font-semibold break-words">
            {props.name}
            {props.role && <span className="font-normal text-muted-foreground"> · {props.role}</span>}
          </span>
          {props.detail && (
            <span className="mt-0.5 block text-sm break-words text-muted-foreground">{props.detail}</span>
          )}
        </span>
      </span>
      {props.children && <span className="flex flex-wrap items-center gap-2">{props.children}</span>}
    </Root>
  )
}
