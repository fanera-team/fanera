import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { workspaceKeys, workspaceListOptions } from '@/entities/workspace'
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

  return { result, onCreated, queryClient, wrapper }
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
  expect(onCreated).toHaveBeenCalledWith(workspace)
  expect(fetchMock).toHaveBeenCalledOnce()
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/workspaces',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: workspace.name }) }),
  )
  expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(false)
})

it('после создания перезапускает начальную загрузку и игнорирует устаревший ответ', async () => {
  let finishInitialGet!: (response: Response) => void
  const initialGet = new Promise<Response>((resolve) => {
    finishInitialGet = resolve
  })
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(initialGet)
    .mockResolvedValueOnce(Response.json(workspace, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ items: [workspace] }))
  vi.stubGlobal('fetch', fetchMock)
  const { result, wrapper } = renderCreation()
  const { result: list } = renderHook(() => useQuery(workspaceListOptions(userId)), { wrapper })

  await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
  expect(list.current.data).toBeUndefined()
  act(() => result.current.submit({ name: workspace.name }))

  await waitFor(() => expect(list.current.data).toEqual({ items: [workspace] }))
  expect(fetchMock.mock.calls.map(([, request]) => request?.method)).toEqual(['GET', 'POST', 'GET'])
  expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)

  await act(async () => finishInitialGet(Response.json({ items: [] })))
  expect(list.current.data).toEqual({ items: [workspace] })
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
