import { createBoardBodySchema } from '@fanera/contracts'
import { useState, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { BoardTitleDialogContent, useBoardTitleForm } from '@/entities/board'
import { Button, Dialog, DialogTrigger, Icon } from '@/shared/components/ui'
import { useCreateBoard } from '../model/use-create-board'

export function CreateBoardDialog({
  userId,
  workspaceId,
}: {
  userId: string
  workspaceId: string
}) {
  const { t } = useTranslation('ui')
  const [open, setOpen] = useState(false)
  const form = useBoardTitleForm(createBoardBodySchema)
  const create = useCreateBoard(userId, workspaceId, () => {
    form.reset()
    setOpen(false)
  })

  const handleOpenChange: ComponentProps<typeof Dialog>['onOpenChange'] = (nextOpen, details) => {
    if (!nextOpen && create.isPending) {
      details.cancel()
      return
    }
    if (!nextOpen) {
      form.reset()
      create.resetError()
    }
    setOpen(nextOpen)
  }

  return (
    <Dialog open={open} closeOnOutsideClick={!create.isPending} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button type="button" className="min-w-43.75" />}>
        <Icon name="plus" />
        {t('boards.create.title')}
      </DialogTrigger>
      <BoardTitleDialogContent
        form={form}
        heading={t('boards.create.title')}
        submitLabel={t('boards.create.submit')}
        error={create.error}
        fallbackError={t('boards.create.error')}
        isPending={create.isPending}
        onSubmit={create.submit}
        onEdit={create.resetError}
      />
    </Dialog>
  )
}
