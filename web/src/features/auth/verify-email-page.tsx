import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation } from 'react-router'
import { Field, FormError, PendingButton } from '@/components/form'
import { Input } from '@/components/ui/input'
import { api, ApiError, showErrors, unwrap } from '@/lib/api'
import { setSession, useSession } from '@/lib/session'
import { AuthLayout, useReturnState } from './auth-layout'
import { CodeField, ResendButton } from './code-field'
import { forgetPassword, typedPassword } from './typed-password'

/** Chỉ tới đây khi server bật xác minh email; bình thường đăng ký xong là vào thẳng. */
export function VerifyEmailPage() {
  const user = useSession((state) => state.user)
  const back = useReturnState()
  const email = (useLocation().state as { email?: string } | null)?.email
  const [remembered] = useState(() => typedPassword(email))
  const [askPassword, setAskPassword] = useState(remembered === '')
  const { register, handleSubmit, setError, formState } = useForm({
    defaultValues: { code: '', password: remembered },
  })
  const { errors, isSubmitting } = formState
  // Đã chép vào form nên không giữ lại sau khi rời trang.
  useEffect(forgetPassword, [])

  if (user) return <Navigate to={back.from} replace />
  if (!email) return <Navigate to="/login" replace />

  const submit = handleSubmit(async ({ code, password }) => {
    try {
      setSession(await unwrap(api.POST('/api/auth/verify-email', { body: { email, code, password } })))
    } catch (error) {
      // Ô phải có mặt trước thì mới nhận lỗi và focus được.
      if (error instanceof ApiError && error.fields.password) flushSync(() => setAskPassword(true))
      showErrors(error, setError, ['code', 'password'])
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
        <CodeField field={register('code')} error={errors.code?.message} />
        {askPassword && (
          <div>
            <Field label="Mật khẩu" hint="Mật khẩu bạn đặt khi đăng ký." error={errors.password?.message}>
              {(control) => (
                <Input
                  {...control}
                  {...register('password', { required: 'Nhập mật khẩu.' })}
                  type="password"
                  autoComplete="current-password"
                />
              )}
            </Field>
            <Link
              to="/forgot-password"
              className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4"
            >
              Quên mật khẩu?
            </Link>
          </div>
        )}
        <FormError message={errors.root?.message} />
        <PendingButton type="submit" pending={isSubmitting} className="w-full">
          Xác minh và đăng nhập
        </PendingButton>
        <ResendButton onResend={() => unwrap(api.POST('/api/auth/resend-code', { body: { email } }))} />
      </form>
    </AuthLayout>
  )
}
