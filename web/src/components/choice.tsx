import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import { cn } from 'cn'

type Option<T> = { value: T; label: string }

/** Hàng lựa chọn một giá trị, bấm lại để bỏ chọn. Dùng cho bộ lọc. */
export function ChoiceGroup<T extends string | number>(props: {
  label: string
  value: T | undefined
  options: Option<T>[]
  onChange: (value: T | undefined) => void
  /** Hiện nhãn phía trên, dùng trong ngăn kéo bộ lọc. */
  showLabel?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className={props.className}>
      <p id={id} className={props.showLabel ? 'mb-2 text-sm font-semibold' : 'sr-only'}>
        {props.label}
      </p>
      <div className={cn('flex gap-2', props.showLabel && 'flex-wrap')}>
        {props.options.map((option) => {
          const active = option.value === props.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => props.onChange(active ? undefined : option.value)}
              className="h-11 shrink-0 rounded-md border border-input bg-background px-4 text-sm font-medium transition-colors outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Chuyển giữa các cách xem cùng một dữ liệu, ví dụ danh sách và bản đồ. */
export function ViewSwitch<T extends string>(props: {
  label: string
  value: T
  options: (Option<T> & { icon: LucideIcon })[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={props.label}
      className={cn('inline-flex rounded-lg bg-bar p-1 text-bar-foreground shadow-float', props.className)}
    >
      {props.options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === props.value}
          onClick={() => props.onChange(value)}
          className="flex h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-sun aria-pressed:bg-sun aria-pressed:text-sun-foreground"
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  )
}
