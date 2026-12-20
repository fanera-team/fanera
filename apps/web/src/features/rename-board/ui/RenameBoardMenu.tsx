import { updateBoardBodySchema, type BoardSummary, type UpdateBoardBody } from '@fanera/contracts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import {
  BoardTitleDialogContent,
  refreshBoardList,
  updateBoard,
  useBoardTitleForm,
} from '@/entities/board'
import {
  Button,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Icon,
} from '@/shared/components/ui'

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
  const queryClient = useQueryClient()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [originalTitle, setOriginalTitle] = useState<string | null>(null)
  const form = useBoardTitleForm(updateBoardBodySchema)
  const title = useWatch({ control: form.control, name: 'title' })
  const mutationKey = ['boards', 'rename', userId, board.id] as const
  const mutationFilter = { mutationKey, exact: true }
  const rename = useMutation({
    mutationKey,
    networkMode: 'always',
    retry: false,
    mutationFn: (body: UpdateBoardBody) => updateBoard(board.id, body),
    onSuccess: async () => {
      await refreshBoardList(queryClient, userId, workspaceId)
      setOriginalTitle(null)
    },
  })

  function resetError() {
    if (rename.error && !queryClient.isMutating(mutationFilter)) rename.reset()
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
        onOpenChange={(open, details) => {
          if (open) return
          if (rename.isPending) {
            details.cancel()
            return
          }
          resetError()
          setOriginalTitle(null)
        }}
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
            if (body.title !== originalTitle && !queryClient.isMutating(mutationFilter)) {
              rename.mutate(body)
            }
          }}
          onEdit={resetError}
        />
      </Dialog>
    </>
  )
}
