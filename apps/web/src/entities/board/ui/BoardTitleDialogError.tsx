import { useTranslation } from 'react-i18next'
import { getRequestErrorMessage } from '@/shared/lib/request-error-message'

export function BoardTitleDialogError({
  error,
  fallbackMessage,
}: {
  error: Error | null
  fallbackMessage: string
}) {
  const { t } = useTranslation('errors')
  if (!error) return null

  return (
    <p role="alert" className="text-destructive text-sm">
      {getRequestErrorMessage(error, t, fallbackMessage)}
    </p>
  )
}
