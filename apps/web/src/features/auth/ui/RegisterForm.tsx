import { registerBodySchema, type RegisterBody } from '@fanera/contracts'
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
import { useRegisterMutation } from '../model/auth-mutations'
import { AuthFormLayout } from './AuthFormLayout'

export function RegisterForm() {
  const { t } = useTranslation(['ui', 'errors'])
  const { t: tValidation } = useTranslation('validation')
  const register = useRegisterMutation()
  const form = useForm<RegisterBody>({
    defaultValues: { name: '', email: '', password: '' },
    resolver: zodResolver(registerBodySchema, { error: authValidationMessages(tValidation) }),
  })

  return (
    <AuthFormLayout
      title={t('auth.registerTitle')}
      alternatePath={routes.login}
      alternateLabel={t('auth.signIn')}
    >
      <Form {...form}>
        <form noValidate className="gap-4 grid" onSubmit={form.handleSubmit(register.submit)}>
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth.name')}</FormLabel>
                <FormControl>
                  <Input autoComplete="name" required {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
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
                  <Input type="password" autoComplete="new-password" required {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {(register.error || register.isRateLimited) && (
            <p role="alert" className="text-destructive text-sm">
              {t(register.error ? getAuthErrorKey(register.error) : 'AUTH_RATE_LIMITED', {
                ns: 'errors',
                defaultValue: t('UNKNOWN', { ns: 'errors' }),
              })}
            </p>
          )}
          <Button
            type="submit"
            disabled={register.isSubmitDisabled}
            loading={register.isSubmitting}
          >
            {t('auth.signUp')}
          </Button>
        </form>
      </Form>
    </AuthFormLayout>
  )
}
