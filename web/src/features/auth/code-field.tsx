import { useEffect, useState } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { Field } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { messageOf } from '@/lib/api'

/** Khớp thời gian chờ tối thiểu giữa hai lần gửi ở server. */
const COOLDOWN_SECONDS = 60

export function CodeField({ field, error }: { field: UseFormRegisterReturn; error?: string }) {
  return (
    <Field label="Mã 6 số" error={error}>
      {(control) => (
        <Input
          {...control}
          {...field}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={10}
          className="h-14 font-display text-2xl font-bold tracking-[0.3em] md:text-2xl"
        />
      )}
    </Field>
  )
}

export function ResendButton({ onResend }: { onResend: () => Promise<unknown> }) {
  const [left, setLeft] = useState(COOLDOWN_SECONDS)
  const waiting = left > 0

  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setLeft((value) => value - 1), 1000)
    return () => clearInterval(timer)
  }, [waiting])

  return (
    <Button
      type="button"
      variant="ghost"
      className="w-full tabular-nums"
      disabled={waiting}
      onClick={() => {
        setLeft(COOLDOWN_SECONDS)
        onResend().catch((error: unknown) => toast.error(messageOf(error)))
      }}
    >
      {waiting ? `Gửi lại mã sau ${left} giây` : 'Gửi lại mã'}
    </Button>
  )
}
