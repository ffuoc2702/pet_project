import { useMutation } from '@tanstack/react-query'
import { useId, type ReactNode } from 'react'
import { toast } from 'sonner'
import { PendingButton } from '@/components/form'
import { PageHeader } from '@/components/page-header'
import { PlayerJersey } from '@/components/player'
import { Switch } from '@/components/ui/switch'
import { useLogout } from '@/features/auth/use-logout'
import { api, messageOf, unwrap } from '@/lib/api'
import { useSession, type Me } from '@/lib/session'

export function AccountPage() {
  const user = useSession((state) => state.user)
  const logout = useLogout()
  if (!user) return null
  return (
    <div className="gutter">
      <title>Tài khoản · Matching Sports</title>
      <div className="max-w-2xl space-y-10">
        <div>
          <PageHeader title="Tài khoản" />
          <div className="flex items-center gap-5">
            <PlayerJersey name={user.displayName} className="size-20 shrink-0" />
            <div className="min-w-0">
              <p className="text-xl font-bold wrap-anywhere">{user.displayName}</p>
              <p className="wrap-anywhere text-muted-foreground">{user.email}</p>
            </div>
          </div>
        </div>
        <Section title="Email">
          <EmailSwitch user={user} />
        </Section>
        <Section title="Phiên đăng nhập">
          <PendingButton variant="outline" pending={logout.isPending} onClick={() => logout.mutate()}>
            Đăng xuất
          </PendingButton>
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="display mb-5 border-b-2 border-foreground pb-2 text-2xl">{title}</h2>
      {children}
    </section>
  )
}

function EmailSwitch({ user }: { user: Me }) {
  const note = useId()
  const save = useMutation({
    mutationFn: (emailNotifications: boolean) =>
      unwrap(api.PATCH('/api/me', { body: { emailNotifications } })),
    onSuccess: (saved) => {
      // Trong lúc chờ có thể đã đổi người dùng ở tab khác.
      if (useSession.getState().user?.id === saved.id) useSession.setState({ user: saved })
    },
    onError: (error) => toast.error(messageOf(error)),
  })
  return (
    <>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 font-semibold">
        Nhận email về kèo của tôi
        <Switch
          checked={save.isPending ? save.variables : user.emailNotifications}
          disabled={save.isPending}
          aria-describedby={note}
          onCheckedChange={(checked) => save.mutate(checked)}
        />
      </label>
      <p id={note} className="mt-1 max-w-prose text-sm text-muted-foreground">
        Chỉ gửi cho việc gấp: xác nhận trận, hủy kèo, có người báo không tới, nhắc trận. Tắt thì thông báo
        trong ứng dụng vẫn có.
      </p>
    </>
  )
}
