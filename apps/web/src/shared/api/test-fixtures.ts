import { authResponseSchema, userPublicSchema } from '@fanera/contracts'

const mockUser = userPublicSchema.parse({
  id: '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345',
  name: 'Test User',
  avatarUrl: null,
})

export const mockAuthResponse = authResponseSchema.parse({
  accessToken: 'test-access-token',
  expiresIn: 900,
  user: mockUser,
})

export const mockOtherAuthResponse = authResponseSchema.parse({
  ...mockAuthResponse,
  accessToken: 'other-test-access-token',
  user: { ...mockUser, id: '84c79d63-2317-4e16-8f02-d2759ec6be14', name: 'Other User' },
})
