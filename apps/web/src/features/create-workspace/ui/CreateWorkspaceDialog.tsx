import { createWorkspaceBodySchema, type CreateWorkspaceBody } from '@fanera/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Icon,
  Input,
} from '@/shared/components/ui'
import { useCreateWorkspace } from '../model/use-create-workspace'

export function CreateWorkspaceDialog({ userId }: { userId: string }) {
  const { t } = useTranslation(['ui', 'common', 'errors', 'validation'])
  const [open, setOpen] = useState(false)
  const form = useForm<CreateWorkspaceBody>({
    defaultValues: { name: '' },
    resolver: zodResolver(createWorkspaceBodySchema, {
      error: (issue) => {
        if (issue.code === 'too_small') return t('validation:required')
        if (issue.code === 'too_big') {
          return t('validation:maxLength', { length: String(issue.maximum) })
        }
        return t('validation:invalidValue')
      },
    }),
  })
  const create = useCreateWorkspace(userId, () => {
    form.reset()
    setOpen(false)
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          if (create.isSubmitting()) return
          create.resetError()
        }
        setOpen(nextOpen)
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            className="max-sm:size-10 max-sm:px-0"
            aria-label={t('navigation.createSpace')}
          />
        }
      >
        <Icon name="plus" />
        <span className="sm:inline hidden">{t('navigation.createSpace')}</span>
      </DialogTrigger>
      <DialogContent autoHeight showCloseButton={!create.isPending}>
        <DialogHeader>
          <DialogTitle>{t('navigation.createSpace')}</DialogTitle>
          <DialogDescription>{t('workspaces.create.description')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form noValidate className="gap-4 grid" onSubmit={form.handleSubmit(create.submit)}>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('workspaces.create.name')}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      required
                      readOnly={create.isPending}
                      onChange={(event) => {
                        field.onChange(event)
                        create.resetError()
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {create.error && (
              <p role="alert" className="text-destructive text-sm">
                {create.error instanceof TypeError
                  ? t('errors:NETWORK')
                  : t('workspaces.create.error')}
              </p>
            )}
            <DialogFooter>
              <DialogClose
                render={<Button type="button" variant="outline" disabled={create.isPending} />}
              >
                {t('common:cancel')}
              </DialogClose>
              <Button type="submit" loading={create.isPending}>
                {t('workspaces.create.submit')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
