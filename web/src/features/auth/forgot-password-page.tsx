import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Field, FormError, PendingButton } from '@/components/form'
import { Input } from '@/components/ui/input'
import { api, showErrors, unwrap } from '@/lib/api'
import { AuthLayout } from './auth-layout'
import { CodeField, ResendButton } from './code-field'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState<string | null>(null)
  return email ? <ResetForm email={email} /> : <RequestForm onSent={setEmail} />
}

const requestCode = (email: string) => unwrap(api.POST('/api/auth/forgot-password', { body: { email } }))

function RequestForm({ onSent }: { onSent: (email: string) => void }) {
  const { register, handleSubmit, setError, formState } = useForm({ defaultValues: { email: '' } })
  const submit = handleSubmit(async ({ email }) => {
    try {
      await requestCode(email)
      onSent(email)
    } catch (error) {
      showErrors(error, setError, ['email'])
    }
  })

  return (
    <AuthLayout title="Quên mật khẩu" intro="Nhập email đã đăng ký để nhận mã đặt lại mật khẩu.">
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field label="Email" error={formState.errors.email?.message}>
          {(control) => (
            <Input
              {...control}
              {...register('email', { required: 'Nhập email của bạn.' })}
              type="email"
              autoComplete="email"
              spellCheck={false}
            />
          )}
        </Field>
        <FormError message={formState.errors.root?.message} />
        <PendingButton type="submit" pending={formState.isSubmitting} className="w-full">
          Gửi mã
        </PendingButton>
      </form>
    </AuthLayout>
  )
}

function ResetForm({ email }: { email: string }) {
  const navigate = useNavigate()
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { code: '', password: '' },
  })
  const { errors, isSubmitting } = formState
  const submit = handleSubmit(async (values) => {
    try {
      await unwrap(api.POST('/api/auth/reset-password', { body: { email, ...values } }))
      toast.success('Đã đổi mật khẩu. Hãy đăng nhập lại.')
      navigate('/login')
    } catch (error) {
      showErrors(error, setError, ['code', 'password'])
    }
  })

  return (
    <AuthLayout
      title="Đặt lại mật khẩu"
      intro={
        <>
          Nếu <strong className="break-words text-foreground">{email}</strong> đã đăng ký, bạn sẽ nhận được mã
          trong ít phút.
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <CodeField field={register('code')} error={errors.code?.message} />
        <Field label="Mật khẩu mới" hint="Ít nhất 10 ký tự." error={errors.password?.message}>
          {(control) => (
            <Input {...control} {...register('password')} type="password" autoComplete="new-password" />
          )}
        </Field>
        <FormError message={errors.root?.message} />
        <PendingButton type="submit" pending={isSubmitting} className="w-full">
          Đổi mật khẩu
        </PendingButton>
        <ResendButton onResend={() => requestCode(email)} />
      </form>
    </AuthLayout>
  )
}
