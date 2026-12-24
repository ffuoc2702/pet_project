import { cn } from 'cn'

/** Khoảng trình độ trên thang 1–5. Luôn đi kèm chữ, nên ẩn với trình đọc màn hình. */
export function LevelRange({ min, max, className }: { min: number; max: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-end gap-0.5', className)} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((level) => (
        <span
          key={level}
          className={cn('w-1.5 rounded-[1px]', level >= min && level <= max ? 'bg-primary' : 'bg-input/50')}
          style={{ height: 4 + level * 2.5 }}
        />
      ))}
    </span>
  )
}
