import { Link } from 'react-router'
import { Button } from './ui/button'

/** Chuyển trang bằng đường dẫn, để Back và chia sẻ link giữ đúng trang. */
export function Pages({
  page,
  count,
  link,
}: {
  page: number
  count: number
  link: (page: number) => string
}) {
  if (count <= 1) return null
  return (
    <nav aria-label="Phân trang" className="mt-6 flex items-center justify-center gap-4">
      {page > 1 && (
        <Button asChild variant="outline">
          <Link to={link(page - 1)}>Trang trước</Link>
        </Button>
      )}
      <span className="text-sm text-muted-foreground tabular-nums">
        Trang {page}/{count}
      </span>
      {page < count && (
        <Button asChild variant="outline">
          <Link to={link(page + 1)}>Trang sau</Link>
        </Button>
      )}
    </nav>
  )
}
