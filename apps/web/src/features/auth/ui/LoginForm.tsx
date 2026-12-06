import { loginBodySchema, type LoginBody } from '@fanera/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@/shared/components/ui'
import { routes } from '@/shared/config/routes'
import { authValidationMessages, getAuthErrorKey } from '../model/auth-messages'
import { useLoginMutation } from '../model/auth-mutations'
import { AuthFormLayout } from './AuthFormLayout'

export function LoginForm() {
  const { t } = useTranslation(['ui', 'errors'])
  const { t: tValidation } = useTranslation('validation')
  const login = useLoginMutation()
  const form = useForm<LoginBody>({
    defaultValues: { email: '', password: '' },
    resolver: zodResolver(loginBodySchema, { error: authValidationMessages(tValidation) }),
  })

  return (
    <AuthFormLayout
      title={t('auth.loginTitle')}
      alternatePath={routes.register}
      alternateLabel={t('auth.signUp')}
    >
      <Form {...form}>
        <form noValidate className="gap-4 grid" onSubmit={form.handleSubmit(login.submit)}>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.email')}</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" required {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.password')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="current-password" required {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {(login.error || login.isRateLimited) && (
            <p role="alert" className="text-destructive text-sm">
              {t(login.error ? getAuthErrorKey(login.error) : 'AUTH_RATE_LIMITED', {
                ns: 'errors',
                defaultValue: t('UNKNOWN', { ns: 'errors' }),
              })}
            </p>
          )}
          <Button type="submit" disabled={login.isSubmitDisabled} loading={login.isSubmitting}>
            {t('auth.signIn')}
          </Button>
        </form>
      </Form>
    </AuthFormLayout>
  )
}
