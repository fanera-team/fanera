import { expect, it } from 'vitest'
import { ApiError } from '../api/api-error'
import { i18n } from './i18n'
import { getRequestErrorMessage } from './request-error-message'

const t = i18n.getFixedT('en', 'errors')
const fallback = 'Could not save the board'

it.each([
  [new TypeError('Failed to fetch'), t('NETWORK')],
  [
    new ApiError(403, { type: 'about:blank', title: 'Denied', status: 403, code: 'RATE_LIMITED' }),
    t('RATE_LIMITED'),
  ],
  [
    new ApiError(403, {
      type: 'about:blank',
      title: 'Denied',
      status: 403,
      code: 'ui:boards.title',
    }),
    t('UNKNOWN'),
  ],
  [new ApiError(403, null), t('FORBIDDEN')],
  [new ApiError(404, null), t('NOT_FOUND')],
  [new ApiError(503, null), fallback],
  [new Error('Unexpected error'), fallback],
])('maps %s to "%s"', (error, message) => {
  expect(getRequestErrorMessage(error, t, fallback)).toBe(message)
})
