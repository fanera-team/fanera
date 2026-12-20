import { createWorkspaceBodySchema, type CreateWorkspaceBody } from '@fanera/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { generatePath, useNavigate } from 'react-router'
import {
  Button,
  Dialog,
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
import { routes } from '@/shared/config/routes'
import { useCreateWorkspace } from '../model/use-create-workspace'
import { workspaceValidationMessages } from '../model/workspace-messages'

export interface CreateWorkspaceDialogProps {
  userId: string
  open: boolean
  onOpenChange?: (open: boolean) => void
  /** False: онбординг без возможности закрыть окно до создания пространства. */
  dismissible?: boolean
  /** False: окно не блокирует остальной интерфейс приложения. */
  modal?: boolean
}

export function CreateWorkspaceDialog({
  userId,
  open,
  onOpenChange,
  dismissible = true,
  modal = true,
}: CreateWorkspaceDialogProps) {
  const { t } = useTranslation(['ui', 'common', 'errors'])
  const { t: tValidation } = useTranslation('validation')
  const navigate = useNavigate()

  const form = useForm<CreateWorkspaceBody>({
    defaultValues: { name: '' },
    resolver: zodResolver(createWorkspaceBodySchema, {
      error: workspaceValidationMessages(tValidation),
    }),
  })
  const create = useCreateWorkspace(userId, (workspace) => {
    form.reset()
    onOpenChange?.(false)
    void navigate(generatePath(routes.workspaceBoards, { workspaceId: workspace.id }))
  })

  function handleOpenChange(nextOpen: boolean, details: { cancel: () => void }) {
    if (!nextOpen) {
      if (create.isPending || !dismissible) {
        details.cancel()
        return
      }
      create.resetError()
    }
    onOpenChange?.(nextOpen)
  }

  return (
    <Dialog
      open={open}
      modal={modal}
      closeOnOutsideClick={dismissible}
      onOpenChange={handleOpenChange}
    >
      <DialogContent autoHeight showCloseButton={dismissible && !create.isPending}>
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
                      autoFocus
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
              {dismissible && (
                <DialogClose
                  render={<Button type="button" variant="outline" disabled={create.isPending} />}
                >
                  {t('common:cancel')}
                </DialogClose>
              )}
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
