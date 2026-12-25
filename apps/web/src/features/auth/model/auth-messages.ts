import type { TFunction } from 'i18next'
import type { z } from 'zod'
import { ApiError } from '@/shared/api'
import { validationMessages } from '@/shared/lib/validation-messages'

export function getAuthErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    return error.problem?.code ?? 'UNKNOWN'
  }
  return error instanceof TypeError ? 'NETWORK' : 'UNKNOWN'
}

export function authValidationMessages(t: TFunction<'validation'>): z.core.$ZodErrorMap {
  const defaultMessage = validationMessages(t)
  return (issue) => {
    const field = issue.path?.[0]
    if (field === 'email') {
      return issue.input === '' ? t('required') : t('invalidEmail')
    }
    if (
      issue.code === 'too_small' &&
      issue.input !== '' &&
      field !== 'name' &&
      issue.minimum !== 1
    ) {
      return t('passwordMinLength', { length: String(issue.minimum) })
    }
    return defaultMessage(issue)
  }
}
