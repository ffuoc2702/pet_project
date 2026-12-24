import { useState } from 'react'
import { inServiceArea, type Point } from '@/components/map/geo'

const reasons: Record<number, string> = {
  1: 'Trình duyệt đang chặn vị trí. Hãy gõ tên khu vực hoặc chọn trên bản đồ.',
  2: 'Không xác định được vị trí của máy. Hãy gõ tên khu vực hoặc chọn trên bản đồ.',
  3: 'Lấy vị trí quá lâu. Hãy thử lại, hoặc gõ tên khu vực.',
}

/** Chỉ xin quyền khi `locate` được gọi, tức là khi người dùng bấm nút. */
export function useMyLocation(onFound: (point: Point) => void) {
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<string>()

  function locate() {
    if (!('geolocation' in navigator)) {
      setProblem(reasons[2])
      return
    }
    setPending(true)
    setProblem(undefined)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPending(false)
        const point = { lat: coords.latitude, lng: coords.longitude }
        if (inServiceArea(point)) onFound(point)
        else setProblem('Bạn đang ở ngoài vùng phục vụ. Hãy gõ tên khu vực muốn tìm.')
      },
      (error) => {
        setPending(false)
        setProblem(reasons[error.code] ?? reasons[2])
      },
      { timeout: 10_000, maximumAge: 5 * 60_000 },
    )
  }
  return { locate, pending, problem }
}
