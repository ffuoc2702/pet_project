import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router'
import { FormError, PendingButton } from '@/components/form'
import { api, showErrors, unwrap } from '@/lib/api'
import { setSession, useSession } from '@/lib/session'
import { AuthLayout, useReturnState } from './auth-layout'
import { CodeField, ResendButton } from './code-field'

export function VerifyEmailPage() {
  const user = useSession((state) => state.user)
  const back = useReturnState()
  const email = (useLocation().state as { email?: string } | null)?.email
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { code: '' } })

  if (user) return <Navigate to={back.from} replace />
  if (!email) return <Navigate to="/login" replace />

  const submit = handleSubmit(async ({ code }) => {
    try {
      setSession(await unwrap(api.POST('/api/auth/verify-email', { body: { email, code } })))
    } catch (error) {
      showErrors(error, setError, ['code'])
    }
  })

  return (
    <AuthLayout
      title="Kiểm tra email"
      intro={
        <>
          Mã xác minh đã gửi tới <strong className="break-words text-foreground">{email}</strong>, có hiệu lực
          10 phút.
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <CodeField field={register('code')} error={formState.errors.code?.message} />
        <FormError message={formState.errors.root?.message} />
        <PendingButton type="submit" pending={formState.isSubmitting} className="w-full">
          Xác minh và đăng nhập
        </PendingButton>
        <ResendButton onResend={() => api.POST('/api/auth/resend-code', { body: { email } })} />
      </form>
    </AuthLayout>
  )
}
