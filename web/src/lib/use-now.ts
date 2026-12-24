import { useEffect, useState } from 'react'

/** Giờ hiện tại, cập nhật mỗi 30 giây để nút và nhãn đổi đúng lúc qua hạn. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
