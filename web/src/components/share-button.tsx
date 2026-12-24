import { Share2 } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { toast } from 'sonner'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Textarea } from './ui/textarea'

/** Mở khay chia sẻ của máy; nơi không có thì chép nội dung kèm đường dẫn. `text` không được chứa liên hệ. */
export function ShareButton({
  title,
  text,
  url,
  ...props
}: { title: string; text: string; url: string } & Omit<ComponentProps<typeof Button>, 'title' | 'children'>) {
  const [manual, setManual] = useState(false)
  const content = `${text}\n${url}`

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
      await navigator.clipboard.writeText(content)
      toast.success('Đã chép nội dung. Dán vào nhóm chat để rủ thêm người.')
    } catch {
      setManual(true)
    }
  }
  return (
    <>
      <Button variant="outline" {...props} onClick={() => void share()}>
        <Share2 aria-hidden="true" />
        Chia sẻ
      </Button>
      <Dialog open={manual} onOpenChange={setManual}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chép để chia sẻ</DialogTitle>
            <DialogDescription>
              Trình duyệt không cho chép tự động. Hãy chọn và chép nội dung dưới đây.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            readOnly
            rows={6}
            value={content}
            aria-label="Nội dung chia sẻ"
            onFocus={(event) => event.currentTarget.select()}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
