import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { Field, FormError, PendingButton } from '@/components/form'
import { Input } from '@/components/ui/input'
import { api, showErrors, unwrap } from '@/lib/api'
import { AuthLayout, useReturnState } from './auth-layout'

type Values = { displayName: string; email: string; password: string }

export function RegisterPage() {
  const back = useReturnState()
  const navigate = useNavigate()
  const { register, handleSubmit, setError, formState } = useForm<Values>({
    defaultValues: { displayName: '', email: '', password: '' },
  })
  const { errors, isSubmitting } = formState

  async function submit(values: Values) {
    try {
      await unwrap(api.POST('/api/auth/register', { body: values }))
      navigate('/verify-email', { state: { ...back, email: values.email } })
    } catch (error) {
      showErrors(error, setError, ['displayName', 'email', 'password'])
    }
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
