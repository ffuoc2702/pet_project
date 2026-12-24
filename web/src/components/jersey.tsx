/** Áo đấu: đơn vị hình ảnh của cả ứng dụng. Áo đặc là có người, áo nét đứt là còn trống. */
export const JERSEY =
  'M8.2 2.600 2 6l2.300 4.900 2.500-1.100V21.400h10.400V9.800l2.500 1.100L22 6l-6.200-3.400c-.5 1.500-2 2.500-3.800 2.500S8.700 4.100 8.200 2.600Z'

export function Jersey({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d={JERSEY}
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeDasharray={filled ? undefined : '2.600 2'}
      />
    </svg>
  )
}

const MAX_SHOWN = 10

/** `closed`: trận đã xác nhận hoặc đã xong, chỉ còn đếm người chơi chứ không mời vào chỗ trống. */
export function Slots({ accepted, slots, closed }: { accepted: number; slots: number; closed?: boolean }) {
  const shown = closed ? accepted : slots
  const left = slots - accepted
  if (closed && accepted === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 @xl:justify-end">
      {shown <= MAX_SHOWN && (
        <span className="flex flex-wrap text-primary">
          {Array.from({ length: shown }, (_, index) => (
            <Jersey key={index} filled={index < accepted} className="size-6" />
          ))}
        </span>
      )}
      <span className="text-sm font-semibold whitespace-nowrap">
        {closed ? `${accepted} người chơi` : left === 0 ? 'Đủ người' : `Còn ${left}/${slots} chỗ`}
      </span>
    </div>
  )
}
