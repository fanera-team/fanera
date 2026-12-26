import { updateBoardBodySchema, type BoardSummary } from '@fanera/contracts'
import { useRef, useState, type ComponentProps } from 'react'
import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { BoardTitleDialogContent, useBoardTitleForm } from '@/entities/board'
import {
  Button,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Icon,
} from '@/shared/components/ui'
import { useRenameBoard } from '../model/use-rename-board'

export function RenameBoardMenu({
  board,
  userId,
  workspaceId,
  className,
}: {
  board: BoardSummary
  userId: string
  workspaceId: string
  className?: string
}) {
  const { t } = useTranslation(['ui', 'common'])
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [originalTitle, setOriginalTitle] = useState<string | null>(null)
  const form = useBoardTitleForm(updateBoardBodySchema)
  const title = useWatch({ control: form.control, name: 'title' })
  const rename = useRenameBoard(userId, workspaceId, board.id, () => setOriginalTitle(null))

  const handleOpenChange: ComponentProps<typeof Dialog>['onOpenChange'] = (open, details) => {
    if (open) return
    if (rename.isPending) {
      details.cancel()
      return
    }
    rename.resetError()
    setOriginalTitle(null)
  }

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={
            <Button
              ref={triggerRef}
              type="button"
              variant="ghost"
              size="icon-m"
              className={className}
            />
          }
          aria-label={t('boards.actions', { title: board.title })}
        >
          <Icon name="ellipsis" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" finalFocus={() => originalTitle === null}>
          <DropdownMenuItem
            onClick={() => {
              form.reset({ title: board.title })
              setOriginalTitle(board.title.trim())
            }}
          >
            {t('boards.rename.action')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={originalTitle !== null}
        closeOnOutsideClick={!rename.isPending}
        onOpenChange={handleOpenChange}
      >
        <BoardTitleDialogContent
          form={form}
          heading={t('boards.rename.title')}
          submitLabel={t('common:save')}
          error={rename.error}
          fallbackError={t('boards.rename.error')}
          isPending={rename.isPending}
          submitDisabled={title.trim() === originalTitle}
          finalFocus={triggerRef}
          onSubmit={(body) => {
            if (body.title !== originalTitle) rename.submit(body)
          }}
          onEdit={rename.resetError}
        />
      </Dialog>
    </>
  )
}
