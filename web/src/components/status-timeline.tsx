import { Check, X } from 'lucide-react'
import { cn } from 'cn'

type Mark = 'done' | 'current' | 'upcoming' | 'stopped'
type Step = { label: string; note?: string; mark: Mark }

const path = [
  { status: 'open', label: 'Nhận người' },
  { status: 'matched', label: 'Đủ người' },
  { status: 'confirmed', label: 'Chủ kèo xác nhận' },
  { status: 'completed', label: 'Hoàn tất' },
]

function stepsOf(status: string, note?: string): Step[] {
  // Server không cho biết kèo dừng ở chặng nào, nên chỉ vẽ điểm đầu và điểm dừng.
  if (status === 'cancelled' || status === 'expired') {
    return [
      { label: 'Đã mở kèo', mark: 'done' },
      { label: status === 'cancelled' ? 'Đã hủy' : 'Đã hết hạn', note, mark: 'stopped' },
    ]
  }
  const reached = path.findIndex((step) => step.status === status)
  return path.map(({ label }, index) => {
    if (index < reached || status === 'completed') return { label, mark: 'done' }
    return index === reached ? { label, note, mark: 'current' } : { label, mark: 'upcoming' }
  })
}

const spoken: Record<Mark, string> = {
  done: 'đã qua',
  current: 'hiện tại',
  upcoming: 'chưa tới',
  stopped: 'đã dừng',
}

/** `note` nằm dưới chặng hiện tại: hạn nhận người, hoặc lý do hủy. */
export function StatusTimeline({ status, note }: { status: string; note?: string }) {
  const steps = stepsOf(status, note)
  return (
    <ol>
      {steps.map((step, index) => (
        <li
          key={step.label}
          aria-current={step.mark === 'current' ? 'step' : undefined}
          className="flex gap-3"
        >
          <span className="flex flex-col items-center" aria-hidden="true">
            <span
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-sm border-2 [&>svg]:size-4',
                step.mark === 'done' && 'border-primary bg-primary text-primary-foreground',
                step.mark === 'current' && 'border-primary bg-sun',
                step.mark === 'upcoming' && 'border-input',
                step.mark === 'stopped' && 'border-destructive bg-destructive text-destructive-foreground',
              )}
            >
              {step.mark === 'done' && <Check strokeWidth={3} />}
              {step.mark === 'stopped' && <X strokeWidth={3} />}
            </span>
            {index < steps.length - 1 && (
              <span
                className={cn('min-h-4 w-0.5 flex-1', step.mark === 'done' ? 'bg-primary' : 'bg-input')}
              />
            )}
          </span>
          <span className={cn('min-w-0 pb-4', step.mark === 'upcoming' && 'text-muted-foreground')}>
            <span
              className={step.mark === 'current' || step.mark === 'stopped' ? 'font-semibold' : undefined}
            >
              {step.label}
            </span>
            <span className="sr-only">, {spoken[step.mark]}</span>
            {step.note && (
              <span className="block text-sm break-words text-muted-foreground">{step.note}</span>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}
