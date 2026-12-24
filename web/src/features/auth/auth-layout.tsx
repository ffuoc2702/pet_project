import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Court } from '@/components/court'

export function AuthLayout(props: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-2">
      <title>{`${props.title} · Matching Sports`}</title>
      <div className="relative hidden overflow-hidden bg-field lg:block">
        <Court className="absolute top-1/2 left-16 w-[52rem] max-w-none -translate-y-1/2 -rotate-6" />
      </div>
      <div className="mx-auto w-full max-w-md px-4 py-12 sm:px-6 lg:self-center">
        <h1 className="display text-4xl text-field-title">{props.title}</h1>
        {props.intro && <p className="mt-3 text-muted-foreground">{props.intro}</p>}
        <div className="mt-8">{props.children}</div>
      </div>
    </div>
  )
}

/** Trang người dùng định vào trước khi bị chuyển sang đăng nhập. */
export function useReturnState(): { from: string } {
  const state = useLocation().state as { from?: unknown } | null
  return { from: typeof state?.from === 'string' ? state.from : '/' }
}
