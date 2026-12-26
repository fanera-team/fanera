import type { ComponentProps } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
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
import { BoardTitleDialogError } from './BoardTitleDialogError'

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
  const { t } = useTranslation(['ui', 'common'])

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
                    autoFocus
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
          <BoardTitleDialogError error={error} fallbackMessage={fallbackError} />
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
