import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { workspaceKeys } from '@/entities/workspace'
import { useCreateWorkspace } from './use-create-workspace'

const userId = '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345'
const workspace = {
  id: '2841e293-0869-456f-a9f1-633f7b6218d4',
  name: 'Team',
  createdAt: '2026-12-12T12:00:00Z',
  myRole: 'owner',
}

function renderCreation() {
  const queryClient = new QueryClient()
  const onCreated = vi.fn()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useCreateWorkspace(userId, onCreated), { wrapper })

  return { result, onCreated, queryClient }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('отправляет один POST при двух отправках подряд и обновляет список текущего пользователя', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json(workspace, { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
  const { result, onCreated, queryClient } = renderCreation()
  const key = workspaceKeys.list(userId)
  const otherKey = workspaceKeys.list('another-user')
  queryClient.setQueryData(key, { items: [] })
  queryClient.setQueryData(otherKey, { items: [] })

  act(() => {
    result.current.submit({ name: workspace.name })
    result.current.submit({ name: workspace.name })
  })

  await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
  expect(fetchMock).toHaveBeenCalledOnce()
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/workspaces',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: workspace.name }) }),
  )
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false)
})

it('назначает новый ключ после изменения названия и сохраняет его при повторе', async () => {
  const firstFailure = new TypeError('First request failed')
  const secondFailure = new TypeError('Second request failed')
  const thirdFailure = new TypeError('Third request failed')
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(firstFailure)
    .mockRejectedValueOnce(secondFailure)
    .mockRejectedValueOnce(thirdFailure)
  vi.stubGlobal('fetch', fetchMock)
  const { result } = renderCreation()

  act(() => result.current.submit({ name: 'Team' }))
  await waitFor(() => expect(result.current.error).toBe(firstFailure))
  act(() => result.current.submit({ name: 'Personal' }))
  await waitFor(() => expect(result.current.error).toBe(secondFailure))
  act(() => result.current.submit({ name: 'Personal' }))
  await waitFor(() => expect(result.current.error).toBe(thirdFailure))

  const keys = fetchMock.mock.calls.map(([, request]) =>
    new Headers(request?.headers).get('Idempotency-Key'),
  )
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toBeTruthy()
  expect(keys[1]).not.toBe(keys[0])
  expect(keys[2]).toBe(keys[1])
})
