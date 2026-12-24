import { Link } from 'react-router'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="gutter py-12">
      <title>Không tìm thấy trang · Matching Sports</title>
      <EmptyState
        heading="h1"
        title="Không có trang này"
        action={
          <Button asChild>
            <Link to="/">Xem các kèo đang mở</Link>
          </Button>
        }
      >
        Đường dẫn có thể đã cũ hoặc bị gõ nhầm.
      </EmptyState>
    </div>
  )
}
