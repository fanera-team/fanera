import type { Board, createBoardBodySchema } from '@fanera/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { validationMessages } from '@/shared/lib/validation-messages'

export type BoardTitleBody = Pick<Board, 'title'>

export function useBoardTitleForm(schema: typeof createBoardBodySchema) {
  const { t } = useTranslation('validation')

  return useForm<BoardTitleBody>({
    defaultValues: { title: '' },
    resolver: zodResolver(schema, { error: validationMessages(t) }),
  })
}
