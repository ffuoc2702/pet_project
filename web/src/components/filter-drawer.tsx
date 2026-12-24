import { SlidersHorizontal } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './ui/sheet'

/** Nút "Lọc" và ngăn kéo từ đáy. Bộ lọc áp dụng ngay khi chọn, nên nút cuối chỉ đóng ngăn kéo. */
export function FilterDrawer(props: {
  activeCount: number
  /** Ví dụ "Xem 12 kèo". */
  resultLabel: string
  onReset: () => void
  children: ReactNode
}) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          aria-label={props.activeCount > 0 ? `Lọc, đang dùng ${props.activeCount} điều kiện` : 'Lọc'}
        >
          <SlidersHorizontal aria-hidden="true" />
          Lọc
          {props.activeCount > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-sm bg-primary px-1 text-xs text-primary-foreground tabular-nums">
              {props.activeCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="gap-0">
        <SheetHeader className="border-b pr-14">
          <SheetTitle>Lọc kèo</SheetTitle>
          <SheetDescription className="sr-only">Kết quả đổi ngay khi bạn chọn.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4">
          {props.children}
        </div>
        <SheetFooter className="flex-row border-t">
          <Button variant="outline" onClick={props.onReset} disabled={props.activeCount === 0}>
            Bỏ lọc
          </Button>
          <SheetClose asChild>
            <Button className="flex-1">{props.resultLabel}</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
