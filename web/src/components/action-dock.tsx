import type { ReactNode } from 'react'
import { cn } from 'cn'

/** Thanh hành động dính đáy ở điện thoại, nằm trên thanh điều hướng dưới. Từ `lg` trở thành khối thường. */
export function ActionDock({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'sticky bottom-(--dock) z-20 -mx-4 flex gap-3 border-t bg-background px-4 pt-3 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)-var(--dock)))] sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:p-0',
        className,
      )}
    >
      {children}
    </div>
  )
}
