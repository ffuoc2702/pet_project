import { useMutation } from '@tanstack/react-query'
import { useId, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Field, FormError, PendingButton } from '@/components/form'
import { PageHeader, SidePage } from '@/components/page-header'
import { PlayerJersey } from '@/components/player'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useLogout } from '@/features/auth/use-logout'
import { api, messageOf, showErrors, unwrap } from '@/lib/api'
import { useSession, type Me } from '@/lib/session'

export function AccountPage() {
  const user = useSession((state) => state.user)
  const logout = useLogout()
  if (!user) return null
  return (
    <>
      <title>Tài khoản · Matching Sports</title>
      <SidePage header={<PageHeader title="Tài khoản" />}>
        <div className="max-w-2xl space-y-10">
          <Section title="Hồ sơ">
            <div className="mb-6 flex items-center gap-5">
              <PlayerJersey name={user.displayName} className="size-20 shrink-0" />
              <div className="min-w-0">
                <p className="text-xl font-bold wrap-anywhere">{user.displayName}</p>
                <p className="wrap-anywhere text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <NameForm key={user.id} user={user} />
          </Section>
          <Section title="Email">
            <EmailSwitch user={user} />
          </Section>
          <Section title="Phiên đăng nhập">
            <PendingButton variant="outline" pending={logout.isPending} onClick={() => logout.mutate()}>
              Đăng xuất
            </PendingButton>
          </Section>
        </div>
      </SidePage>
    </>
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

/** Trong lúc chờ có thể đã đổi người dùng ở tab khác, nên chỉ ghi khi vẫn là người đó. */
function updateUser(saved: Me) {
  if (useSession.getState().user?.id === saved.id) useSession.setState({ user: saved })
}

function NameForm({ user }: { user: Me }) {
  const { register, handleSubmit, setError, reset, formState } = useForm({
    defaultValues: { displayName: user.displayName },
  })
  const { errors, isSubmitting, isDirty } = formState
  const submit = handleSubmit(async (body) => {
    try {
      const saved = await unwrap(api.PATCH('/api/me', { body }))
      updateUser(saved)
      reset({ displayName: saved.displayName })
      toast.success('Đã đổi tên.')
    } catch (error) {
      showErrors(error, setError, ['displayName'])
    }
  })
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Tên hiển thị" hint="Tên mọi người gọi bạn trên sân." error={errors.displayName?.message}>
        {(control) => <Input {...control} {...register('displayName')} autoComplete="nickname" />}
      </Field>
      <FormError message={errors.root?.message} />
      <PendingButton type="submit" pending={isSubmitting} disabled={!isDirty}>
        Lưu
      </PendingButton>
    </form>
  )
}

function EmailSwitch({ user }: { user: Me }) {
  const note = useId()
  const save = useMutation({
    mutationFn: (emailNotifications: boolean) =>
      unwrap(api.PATCH('/api/me', { body: { emailNotifications } })),
    onSuccess: updateUser,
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
