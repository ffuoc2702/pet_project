import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { Point } from '@/components/map/geo'
import { api, unwrap } from '@/lib/api'

const MIN_LETTERS = 2

function useDebounced(value: string, milliseconds: number): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), milliseconds)
    return () => clearTimeout(timer)
  }, [value, milliseconds])
  return settled
}

/** Gợi ý theo chữ đang gõ. Khóa cache theo từ khóa nên kết quả về trễ không ghi đè kết quả mới. */
export function usePlaces(text: string, enabled: boolean) {
  const q = useDebounced(text.trim(), 300)
  return useQuery({
    queryKey: ['places', q],
    queryFn: ({ signal }) => unwrap(api.GET('/api/places', { params: { query: { q } }, signal })),
    enabled: enabled && q.length >= MIN_LETTERS,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: false,
  })
}

export const reverseGeocode = ({ lat, lng }: Point) =>
  queryOptions({
    queryKey: ['places', 'reverse', lat, lng],
    queryFn: () => unwrap(api.GET('/api/places/reverse', { params: { query: { lat, lng } } })),
    staleTime: Infinity,
    retry: false,
  })
