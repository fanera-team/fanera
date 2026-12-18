import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { i18n } from '@/shared/lib/i18n'
import { CreateBoardDialog } from './CreateBoardDialog'

const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'

async function openDialog() {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CreateBoardDialog userId={mockAuthResponse.user.id} workspaceId={workspaceId} />
    </QueryClientProvider>,
  )

  const trigger = screen.getByRole('button', { name: 'Create board' })
  await user.click(trigger)
  const dialog = within(screen.getByRole('dialog', { name: 'Create board' }))
  const title = dialog.getByRole('textbox', { name: 'Board name' })
  const submit = dialog.getByRole('button', { name: 'Create' })

  return { user, trigger, dialog, title, submit }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it.each([
  { value: '   ', error: 'Required field' },
  { value: 'a'.repeat(201), error: 'Enter no more than 200 characters' },
])('shows the validation message "$error" without sending a request', async ({ value, error }) => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const { user, dialog, title, submit } = await openDialog()

  expect(title).toHaveFocus()
  fireEvent.change(title, { target: { value } })
  await user.click(submit)

  expect(await dialog.findByText(error)).toBeVisible()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('blocks duplicate submits and dismissal while the request is pending', async () => {
  let resolveResponse: (response: Response) => void = () => undefined
  const pendingResponse = new Promise<Response>((resolve) => {
    resolveResponse = resolve
  })
  const fetchMock = vi.fn(() => pendingResponse)
  vi.stubGlobal('fetch', fetchMock)
  const { user, trigger, dialog, title, submit } = await openDialog()
  const form = submit.closest('form')!

  fireEvent.change(title, { target: { value: 'Architecture' } })
  fireEvent.submit(form)
  fireEvent.submit(form)

  await vi.waitFor(() => expect(submit).toBeDisabled())
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(title).toHaveAttribute('readonly')
  expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  expect(dialog.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: 'Create board' })).toBeVisible()

  resolveResponse(
    Response.json(
      {
        workspaceId,
        id: '2d6d7df4-bedf-4f4a-9a9b-5066672e6e90',
        title: 'Architecture',
        owner: mockAuthResponse.user,
        myRole: 'owner',
        updatedAt: '2026-12-17T12:00:00Z',
      },
      { status: 201 },
    ),
  )

  await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(trigger).toHaveFocus()
})

it('clears the error on edit and sends a new key for a different title', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Network error'))
  vi.stubGlobal('fetch', fetchMock)
  const { user, dialog, title, submit } = await openDialog()

  await user.type(title, 'Original')
  await user.click(submit)
  expect(await dialog.findByRole('alert')).toHaveTextContent('Could not reach the server')

  fireEvent.change(title, { target: { value: '  Updated  ' } })
  expect(dialog.queryByRole('alert')).not.toBeInTheDocument()
  await user.click(submit)
  expect(await dialog.findByRole('alert')).toBeVisible()

  const [first, second] = fetchMock.mock.calls.map(([, request]) => ({
    key: new Headers(request?.headers).get('Idempotency-Key'),
    body: request?.body,
  }))
  expect(first).toMatchObject({ body: JSON.stringify({ title: 'Original' }) })
  expect(second).toMatchObject({ body: JSON.stringify({ title: 'Updated' }) })
  expect(first.key).toBeTruthy()
  expect(second.key).toBeTruthy()
  expect(second.key).not.toBe(first.key)
})
