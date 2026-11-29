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
import { authValidationMessages, getAuthErrorKey } from '../model/auth-messages'
import { useLoginMutation } from '../model/auth-mutations'

export function LoginForm() {
  const { t } = useTranslation(['ui', 'errors'])
  const { t: tValidation } = useTranslation('validation')
  const login = useLoginMutation()
  const form = useForm<LoginBody>({
    defaultValues: { email: '', password: '' },
    resolver: zodResolver(loginBodySchema, { error: authValidationMessages(tValidation) }),
  })

  return (
    <Form {...form}>
      <form
        noValidate
        className="gap-4 grid"
        onSubmit={form.handleSubmit((body) => login.mutate(body))}
      >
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
        {login.error && (
          <p role="alert" className="text-destructive text-sm">
            {t(getAuthErrorKey('login', login.error), { ns: 'errors' })}
          </p>
        )}
        <Button type="submit" disabled={login.isPending}>
          {t('auth.signIn')}
        </Button>
      </form>
    </Form>
  )
}
