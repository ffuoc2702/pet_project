import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * Nhóm ô không bắt buộc, gập sẵn để form ngắn. `summary` cho biết bên trong có gì mà không cần mở.
 * Có lỗi ở một ô bên trong thì truyền `open` để ô đó hiện ra.
 */
export function MoreFields(props: { title: string; summary: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={props.open} className="group rounded-lg border border-input">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-3 outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{props.title}</span>
          <span className="block text-sm break-words text-muted-foreground">{props.summary}</span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 transition-transform duration-200 ease-out group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="space-y-5 border-t border-input p-4">{props.children}</div>
    </details>
  )
}
