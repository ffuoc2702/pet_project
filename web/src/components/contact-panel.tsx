import { Check, Copy, LockKeyhole, Phone } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from './ui/button'

/** Liên hệ là chữ tự do; chỉ tạo đường dẫn gọi khi tìm thấy đúng dạng số điện thoại Việt Nam. */
function phoneIn(contact: string): string | undefined {
  return /(?:\+84|\b0)(?:[ .-]?\d){9}(?!\d)/.exec(contact)?.[0].replace(/[ .-]/g, '')
}

/** Liên hệ của trận. Không có `contact` nghĩa là kèo chưa được xác nhận, khung giải thích khi nào sẽ mở. */
export function ContactPanel({ contact, name }: { contact?: string | null; name?: string }) {
  const [copied, setCopied] = useState(false)

  if (!contact) {
    return (
      <div className="flex gap-3 rounded-lg bg-muted p-4">
        <LockKeyhole className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div>
          <p className="font-semibold">Liên hệ chưa mở</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Người đã có chỗ sẽ thấy liên hệ khi chủ kèo xác nhận trận.
          </p>
        </div>
      </div>
    )
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Không sao chép được. Hãy chọn và sao chép thủ công.')
    }
  }

  const phone = phoneIn(contact)
  return (
    <div className="rounded-lg border-2 border-primary p-4">
      <p className="text-sm text-muted-foreground">Liên hệ{name && ` ${name}`}</p>
      <p className="mt-1 text-lg font-semibold break-words select-all">{contact}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {phone && (
          <Button asChild>
            <a href={`tel:${phone}`}>
              <Phone aria-hidden="true" />
              Gọi
            </a>
          </Button>
        )}
        <Button variant="outline" onClick={() => void copy(phone ?? contact)}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Đã chép' : 'Sao chép'}</span>
        </Button>
      </div>
    </div>
  )
}
