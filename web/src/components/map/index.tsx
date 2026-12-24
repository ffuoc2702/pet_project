import { cn } from 'cn'
import { Component, lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * MapLibre nặng hơn 1 MB nên chỉ tải khi bản đồ hiện ra. Bản đồ hỏng (mất mạng, bị chặn, máy không có WebGL)
 * thì `hint` chỉ cách làm tiếp, phần còn lại của trang vẫn dùng được.
 */
function lazyMap<Props extends object>(load: () => Promise<{ default: ComponentType<Props> }>, hint: string) {
  return function MapFrame({ className, ...props }: Props & { className?: string }) {
    // `lazy` nhớ cả lần tải lỗi, nên mỗi lần thử lại cần một bản mới.
    const [{ Content, attempt }, setContent] = useState(() => ({ Content: lazy(load), attempt: 0 }))
    const retry = () => setContent({ Content: lazy(load), attempt: attempt + 1 })
    // TypeScript không suy ra được props của `lazy` với kiểu tổng quát.
    const LoadedMap = Content as unknown as ComponentType<object>
    return (
      <div className={cn('relative isolate overflow-hidden bg-muted', className)}>
        <Boundary
          key={attempt}
          fallback={
            <div
              role="alert"
              className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-4 text-center"
            >
              <p className="font-semibold">Không tải được bản đồ.</p>
              <p className="max-w-xs text-sm text-muted-foreground">{hint}</p>
              <Button type="button" variant="outline" onClick={retry}>
                Thử lại
              </Button>
            </div>
          }
        >
          <Suspense fallback={<span className="sr-only">Đang tải bản đồ</span>}>
            <LoadedMap {...props} />
          </Suspense>
        </Boundary>
      </div>
    )
  }
}

export const ListingMap = lazyMap(
  () => import('./listing-map'),
  'Danh sách kèo vẫn dùng được như bình thường.',
)
export const LocationPicker = lazyMap(
  () => import('./location-picker'),
  'Bạn vẫn có thể gõ tên sân ở ô tìm kiếm để lấy vị trí.',
)
export const VenueMap = lazyMap(() => import('./venue-map'), 'Nút “Chỉ đường” vẫn mở được ứng dụng bản đồ.')
