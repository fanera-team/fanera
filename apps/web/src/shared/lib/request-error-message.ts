import type { TFunction } from 'i18next'
import { ApiError } from '../api/api-error'

export function getRequestErrorMessage(
  error: unknown,
  t: TFunction<'errors'>,
  fallbackMessage: string,
): string {
  if (error instanceof TypeError) return t('NETWORK')
  if (error instanceof ApiError) {
    if (error.problem) {
      return t(error.problem.code, {
        nsSeparator: false,
        keySeparator: false,
        defaultValue: t('UNKNOWN'),
      })
    }
    if (error.status === 403) return t('FORBIDDEN')
    if (error.status === 404) return t('NOT_FOUND')
  }
  return fallbackMessage
}
