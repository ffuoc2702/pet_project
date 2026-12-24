import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate } from 'react-router'
import { Field, FormError, PendingButton } from '@/components/form'
import { Input } from '@/components/ui/input'
import { api, ApiError, messageOf, unwrap } from '@/lib/api'
import { setSession, useSession } from '@/lib/session'
import { AuthLayout, useReturnState } from './auth-layout'
import { rememberPassword } from './typed-password'

type Values = { email: string; password: string }

export function LoginPage() {
  const user = useSession((state) => state.user)
  const back = useReturnState()
  const navigate = useNavigate()
  const { register, handleSubmit, setError, formState } = useForm<Values>()
  const { errors, isSubmitting } = formState

  if (user) return <Navigate to={back.from} replace />

  async function submit(values: Values) {
    try {
      setSession(await unwrap(api.POST('/api/auth/login', { body: values })))
    } catch (error) {
      if (error instanceof ApiError && error.code === 'EMAIL_NOT_VERIFIED') {
        // Gửi hỏng thì trang sau vẫn có nút gửi lại.
        await api.POST('/api/auth/resend-code', { body: { email: values.email } }).catch(() => undefined)
        rememberPassword(values.email, values.password)
        navigate('/verify-email', { state: { ...back, email: values.email } })
        return
      }
      setError('root', { message: messageOf(error) })
    }
  }

  return (
    <AuthLayout
      title="Đăng nhập"
      intro={
        <>
          Chưa có tài khoản?{' '}
          <Link
            to="/register"
            state={back}
            className="font-semibold text-primary underline underline-offset-4"
          >
            Đăng ký
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        <Field label="Email" error={errors.email?.message}>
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
        <Field label="Mật khẩu" error={errors.password?.message}>
          {(control) => (
            <Input
              {...control}
              {...register('password', { required: 'Nhập mật khẩu.' })}
              type="password"
              autoComplete="current-password"
            />
          )}
        </Field>
        <FormError message={errors.root?.message} />
        <PendingButton type="submit" pending={isSubmitting} className="w-full">
          Đăng nhập
        </PendingButton>
        <p className="text-center text-sm">
          <Link to="/forgot-password" className="text-primary underline underline-offset-4">
            Quên mật khẩu?
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
