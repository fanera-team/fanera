import { afterEach, describe, expect, it, vi } from 'vitest'
import { currentUserQueryKey } from '@/entities/user'
import { clearAccessToken } from '@/shared/api'
import { refreshSession } from '@/shared/api'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { userPublicSchema } from '@fanera/contracts'
import { queryClient } from './query-client'

afterEach(() => {
  vi.unstubAllGlobals()
  clearAccessToken()
  queryClient.clear()
})

describe('queryClient session updates', () => {
  it('replaces the cached user after a successful background refresh', async () => {
    const refreshedUser = userPublicSchema.parse({
      ...mockAuthResponse.user,
      id: '5a1e9c72-8020-4ce3-9229-a390f2f67381',
      name: 'Refreshed User',
    })
    queryClient.setQueryData(currentUserQueryKey, mockAuthResponse.user)

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ ...mockAuthResponse, user: refreshedUser, accessToken: 'refreshed-token' }),
      ),
    )

    await refreshSession()

    expect(queryClient.getQueryData(currentUserQueryKey)).toEqual(refreshedUser)
  })
})
