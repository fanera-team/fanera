import type { TFunction } from 'i18next'
import type { z } from 'zod'
import { ApiError } from '@/shared/api'

export function getAuthErrorKey(action: 'login' | 'register', error: Error) {
  if (error instanceof ApiError) {
    if (action === 'login' && error.status === 401) return 'INVALID_CREDENTIALS'
    if (action === 'register' && error.status === 409) return 'EMAIL_ALREADY_EXISTS'
    if (error.status === 429) return 'AUTH_RATE_LIMITED'
  }
  return error instanceof TypeError ? 'NETWORK' : 'UNKNOWN'
}

export function authValidationMessages(t: TFunction<'validation'>): z.core.$ZodErrorMap {
  return (issue) => {
    const field = issue.path?.[0]
    if (field === 'email') {
      return issue.input === '' ? t('required') : t('invalidEmail')
    }
    if (issue.code === 'too_small') {
      if (issue.input === '' || field === 'name' || issue.minimum === 1) return t('required')
      return t('passwordMinLength', { length: String(issue.minimum) })
    }
    if (issue.code === 'too_big') {
      return t('maxLength', { length: String(issue.maximum) })
    }
    return t('invalidValue')
  }
}
