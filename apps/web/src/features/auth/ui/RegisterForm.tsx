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
import { authValidationMessages, getAuthErrorKey } from '../model/auth-messages'
import { useRegisterMutation } from '../model/auth-mutations'

export function RegisterForm() {
  const { t } = useTranslation(['ui', 'errors'])
  const { t: tValidation } = useTranslation('validation')
  const register = useRegisterMutation()
  const form = useForm<RegisterBody>({
    defaultValues: { name: '', email: '', password: '' },
    resolver: zodResolver(registerBodySchema, { error: authValidationMessages(tValidation) }),
  })

  return (
    <Form {...form}>
      <form
        noValidate
        className="gap-4 grid"
        onSubmit={form.handleSubmit((body) => register.mutate(body))}
      >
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
        {register.error && (
          <p role="alert" className="text-destructive text-sm">
            {t(getAuthErrorKey('register', register.error), { ns: 'errors' })}
          </p>
        )}
        <Button type="submit" disabled={register.isPending}>
          {t('auth.signUp')}
        </Button>
      </form>
    </Form>
  )
}
