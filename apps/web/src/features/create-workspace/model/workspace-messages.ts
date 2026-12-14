import type { TFunction } from 'i18next'
import type { z } from 'zod'

export function workspaceValidationMessages(t: TFunction<'validation'>): z.core.$ZodErrorMap {
  return (issue) => {
    if (issue.code === 'too_small') return t('required')
    if (issue.code === 'too_big') return t('maxLength', { length: String(issue.maximum) })
    return t('invalidValue')
  }
}
