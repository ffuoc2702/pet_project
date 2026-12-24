import type { ReactNode } from 'react'
import { messageOf } from '@/lib/api'
import { Jersey } from './jersey'
import { Button } from './ui/button'

export function EmptyState(props: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg bg-muted px-6 py-14 text-center">
      <span className="flex text-primary" aria-hidden="true">
        <Jersey filled={false} className="size-10" />
        <Jersey filled={false} className="size-10" />
        <Jersey filled={false} className="size-10" />
      </span>
      <h2 className="display text-2xl">{props.title}</h2>
      <p className="max-w-md text-muted-foreground">{props.children}</p>
      {props.action && <div className="mt-2">{props.action}</div>}
    </div>
  )
}

export function ErrorState({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg bg-muted p-6">
      <p>{messageOf(error)}</p>
      <Button variant="outline" onClick={retry}>
        Thử lại
      </Button>
    </div>
  )
}
