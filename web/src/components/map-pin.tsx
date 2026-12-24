import type { ComponentProps } from 'react'
import { cn } from 'cn'

/**
 * Ghim kèo trên bản đồ: tấm biển nhỏ ghi giờ, mũi nhọn chỉ đúng tọa độ. Neo `bottom` khi đặt vào MapLibre.
 * `label` là câu đầy đủ cho trình đọc màn hình, ví dụ "18:00, Sân Tao Đàn, còn 2 chỗ".
 */
export function MapPin({
  time,
  label,
  selected = false,
  full = false,
  className,
  ...props
}: { time: string; label: string; selected?: boolean; full?: boolean } & Omit<
  ComponentProps<'button'>,
  'children'
>) {
  const fill = selected ? 'bg-signal fill-signal' : full ? 'bg-pin-full fill-pin-full' : 'bg-court fill-court'
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      className={cn(
        'group relative flex h-11 min-w-11 font-sans cursor-pointer flex-col items-center justify-end outline-none',
        selected && 'z-10',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'flex origin-bottom flex-col items-center transition-transform duration-150 ease-out',
          selected ? 'scale-115' : 'group-hover:scale-108',
        )}
      >
        <span
          className={cn(
            'rounded-md border-2 border-white px-2 py-0.5 text-[0.9375rem] leading-6 font-bold text-white tabular-nums shadow-float group-focus-visible:ring-[3px] group-focus-visible:ring-ring',
            fill,
          )}
        >
          {time}
        </span>
        <svg viewBox="0 0 14 9" className="relative -mt-0.5 h-[9px] w-3.5" aria-hidden="true">
          <path d="M0 0h14L7 9Z" fill="#ffffff" />
          <path d="M2.6 0h8.8L7 5.8Z" className={fill} />
        </svg>
      </span>
    </button>
  )
}

/** Cụm kèo ở gần nhau. Neo `center`. */
export function MapCluster({ count, className, ...props }: { count: number } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-label={`${count} kèo ở khu vực này, phóng to để xem`}
      className={cn(
        'grid size-11 cursor-pointer place-items-center rounded-full border-[3px] font-sans border-court bg-sun text-base font-bold text-sun-foreground tabular-nums shadow-float outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
        count >= 10 && 'size-12',
        count >= 100 && 'size-14',
        className,
      )}
      {...props}
    >
      {count}
    </button>
  )
}

/** Ghim đặt vị trí sân khi tạo kèo hoặc chọn tâm tìm kiếm. Neo `bottom`. */
export function DropPin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 48" className={cn('h-12 w-9 drop-shadow-md', className)} aria-hidden="true">
      <path
        d="M18 47C8 34 2 26 2 17a16 16 0 0 1 32 0c0 9-6 17-16 30Z"
        fill="#c8231a"
        stroke="#ffffff"
        strokeWidth="2.500"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="17" r="6" fill="#ffffff" />
    </svg>
  )
}
