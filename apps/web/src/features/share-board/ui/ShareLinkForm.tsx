import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@/shared/components/ui'
import {
  shareLinkFormSchema,
  shareLinkRoleSchema,
  type ShareLinkFormValues,
} from '../model/share-board'

export function ShareLinkForm({
  busy,
  creating,
  error,
  onSubmit,
}: {
  busy: boolean
  creating: boolean
  error: string | null
  onSubmit: (values: ShareLinkFormValues) => void
}) {
  const { t } = useTranslation(['ui', 'validation'])
  const form = useForm<ShareLinkFormValues>({
    defaultValues: { role: 'viewer', expirationDate: '' },
    resolver: zodResolver(shareLinkFormSchema, {
      error: (issue) =>
        issue.code === 'custom' ? t('shareBoard.expirationInPast') : t('validation:invalidValue'),
    }),
  })

  return (
    <Form {...form}>
      <form
        className="gap-3 grid"
        noValidate
        onSubmit={(event) => {
          const dateInput = event.currentTarget.elements.namedItem('expirationDate')
          if (dateInput instanceof HTMLInputElement && dateInput.validity.badInput) {
            event.preventDefault()
            form.setError(
              'expirationDate',
              { message: t('validation:invalidValue') },
              { shouldFocus: true },
            )
            return
          }
          void form.handleSubmit(onSubmit)(event)
        }}
      >
        <div className="gap-3 grid min-[400px]:grid-cols-2">
          <FormField
            control={form.control}
            name="role"
            render={({ field }) => (
              <FormItem className="content-start">
                <FormLabel>{t('shareBoard.linkRole')}</FormLabel>
                <FormControl>
                  <select
                    {...field}
                    disabled={busy}
                    className="h-10 rounded-md border-input bg-card px-3 text-body text-foreground focus-visible:border-ring focus-visible:ring-ring disabled:bg-disabled disabled:text-disabled-foreground w-full border outline-none focus-visible:ring-2"
                  >
                    {shareLinkRoleSchema.options.map((role) => (
                      <option key={role} value={role}>
                        {t(`roles.${role}`)}
                      </option>
                    ))}
                  </select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="expirationDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('shareBoard.expiration')}</FormLabel>
                <FormControl>
                  <Input {...field} type="date" disabled={busy} className="h-10" />
                </FormControl>
                <FormDescription className="text-caption">
                  {t('shareBoard.expirationHint')}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        {error && (
          <p role="alert" className="text-destructive text-body">
            {error}
          </p>
        )}
        <Button type="submit" loading={creating} disabled={busy}>
          {t('shareBoard.create')}
        </Button>
      </form>
    </Form>
  )
}
