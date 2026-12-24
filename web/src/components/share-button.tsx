import { Share2 } from 'lucide-react'
import type { ComponentProps } from 'react'
import { toast } from 'sonner'
import { Button } from './ui/button'

/** Mở khay chia sẻ của máy; nơi không có thì chép nội dung kèm đường dẫn. `text` không được chứa liên hệ. */
export function ShareButton({
  title,
  text,
  url,
  ...props
}: { title: string; text: string; url: string } & Omit<ComponentProps<typeof Button>, 'title' | 'children'>) {
  async function share() {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      toast.success('Đã chép nội dung. Dán vào nhóm chat để rủ thêm người.')
    } catch {
      toast.error('Không chép được. Hãy sao chép đường dẫn trên thanh địa chỉ.')
    }
  }
  return (
    <Button variant="outline" {...props} onClick={() => void share()}>
      <Share2 aria-hidden="true" />
      Chia sẻ
    </Button>
  )
}
