import type { ComponentProps } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/shared/api'
import {
  Button,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from '@/shared/components/ui'
import type { BoardTitleBody } from '../model/use-board-title-form'

interface BoardTitleDialogContentProps {
  form: UseFormReturn<BoardTitleBody>
  heading: string
  submitLabel: string
  error: Error | null
  fallbackError: string
  isPending: boolean
  submitDisabled?: boolean
  finalFocus?: ComponentProps<typeof DialogContent>['finalFocus']
  onSubmit: (body: BoardTitleBody) => void
  onEdit: () => void
}

export function BoardTitleDialogContent({
  form,
  heading,
  submitLabel,
  error,
  fallbackError,
  isPending,
  submitDisabled,
  finalFocus,
  onSubmit,
  onEdit,
}: BoardTitleDialogContentProps) {
  const { t } = useTranslation(['ui', 'common', 'errors'])

  function requestErrorMessage(error: Error) {
    if (error instanceof TypeError) return t('errors:NETWORK')
    if (error instanceof ApiError) {
      if (error.problem) {
        return t(error.problem.code, {
          ns: 'errors',
          nsSeparator: false,
          keySeparator: false,
          defaultValue: t('errors:UNKNOWN'),
        })
      }
      if (error.status === 403) return t('errors:FORBIDDEN')
      if (error.status === 404) return t('errors:NOT_FOUND')
    }
    return fallbackError
  }

  return (
    <DialogContent autoHeight showCloseButton={!isPending} finalFocus={finalFocus}>
      <DialogHeader>
        <DialogTitle>{heading}</DialogTitle>
        <DialogDescription>{t('boards.titleField.description')}</DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form noValidate className="gap-4 grid" onSubmit={form.handleSubmit(onSubmit)}>
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('boards.titleField.name')}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    required
                    readOnly={isPending}
                    onChange={(event) => {
                      field.onChange(event)
                      onEdit()
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {requestErrorMessage(error)}
            </p>
          )}
          <DialogFooter className="pt-2 pb-0">
            <DialogClose render={<Button type="button" variant="outline" disabled={isPending} />}>
              {t('common:cancel')}
            </DialogClose>
            <Button type="submit" loading={isPending} disabled={submitDisabled}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </DialogContent>
  )
}
