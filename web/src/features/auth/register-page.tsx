import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate } from 'react-router'
import { Field, FormError, PendingButton } from '@/components/form'
import { Input } from '@/components/ui/input'
import { api, ApiError, messageOf, showErrors, unwrap } from '@/lib/api'
import { setSession, useSession } from '@/lib/session'
import { AuthLayout, useReturnState } from './auth-layout'
import { rememberPassword } from './typed-password'

type Values = { displayName: string; email: string; password: string }

export function RegisterPage() {
  const user = useSession((state) => state.user)
  const back = useReturnState()
  const navigate = useNavigate()
  const { register, handleSubmit, setError, formState } = useForm<Values>({
    defaultValues: { displayName: '', email: '', password: '' },
  })
  const { errors, isSubmitting } = formState

  if (user) return <Navigate to={back.from} replace />

  /** Đăng ký xong thì vào luôn; chỉ nhập mã khi server đòi xác minh email. */
  async function signIn({ email, password }: Values) {
    try {
      setSession(await unwrap(api.POST('/api/auth/login', { body: { email, password } })))
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      if (code === 'EMAIL_NOT_VERIFIED') {
        rememberPassword(email, password)
        navigate('/verify-email', { state: { ...back, email } })
        return
      }
      setError('root', {
        // Server không nói thẳng email đã có tài khoản, chỉ lộ ra khi mật khẩu vừa đặt không vào được.
        message:
          code === 'INVALID_CREDENTIALS'
            ? 'Có thể email này đã có tài khoản. Hãy đăng nhập hoặc đặt lại mật khẩu.'
            : messageOf(error),
      })
    }
  }

  async function submit(values: Values) {
    try {
      await unwrap(api.POST('/api/auth/register', { body: values }))
    } catch (error) {
      showErrors(error, setError, ['displayName', 'email', 'password'])
      return
    }
    await signIn(values)
  }

  return (
    <AuthLayout
      title="Đăng ký"
      intro={
        <>
          Đã có tài khoản?{' '}
          <Link to="/login" state={back} className="font-semibold text-primary underline underline-offset-4">
            Đăng nhập
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        <Field
          label="Tên hiển thị"
          hint="Tên mọi người gọi bạn trên sân."
          error={errors.displayName?.message}
        >
          {(control) => <Input {...control} {...register('displayName')} autoComplete="nickname" />}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(control) => (
            <Input {...control} {...register('email')} type="email" autoComplete="email" spellCheck={false} />
          )}
        </Field>
        <Field
          label="Mật khẩu"
          hint="Ít nhất 10 ký tự. Một câu dễ nhớ là đủ."
          error={errors.password?.message}
        >
          {(control) => (
            <Input {...control} {...register('password')} type="password" autoComplete="new-password" />
          )}
        </Field>
        <FormError message={errors.root?.message} />
        <PendingButton type="submit" pending={isSubmitting} className="w-full">
          Đăng ký
        </PendingButton>
      </form>
    </AuthLayout>
  )
}
