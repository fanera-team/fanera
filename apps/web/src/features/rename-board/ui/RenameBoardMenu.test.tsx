import type { BoardSummary } from '@fanera/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { i18n } from '@/shared/lib/i18n'
import { RenameBoardMenu } from './RenameBoardMenu'

const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
const board = {
  id: '2d6d7df4-bedf-4f4a-9a9b-5066672e6e90',
  title: 'Release plan',
  owner: mockAuthResponse.user,
  myRole: 'editor',
  updatedAt: '2026-12-17T12:00:00Z',
} satisfies BoardSummary

async function openDialog() {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RenameBoardMenu board={board} userId={mockAuthResponse.user.id} workspaceId={workspaceId} />
    </QueryClientProvider>,
  )

  const trigger = screen.getByRole('button', { name: 'Actions for Release plan' })
  await user.click(trigger)
  await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Rename board' }))
  const title = dialog.getByRole('textbox', { name: 'Board name' })
  const submit = dialog.getByRole('button', { name: 'Save' })
  return { user, trigger, dialog, title, submit }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('prefills the title, rejects an unchanged submission and restores focus on cancel', async () => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const { user, dialog, trigger, title, submit } = await openDialog()

  expect(title).toHaveValue(board.title)
  expect(submit).toBeDisabled()
  fireEvent.change(title, { target: { value: ` ${board.title} ` } })
  expect(submit).toBeDisabled()
  await user.keyboard('{Enter}')
  expect(fetchMock).not.toHaveBeenCalled()

  await user.click(dialog.getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it.each([
  { value: '   ', error: 'Required field' },
  { value: 'a'.repeat(201), error: 'Enter no more than 200 characters' },
])('renders validation error "$error" without sending an update', async ({ value, error }) => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const { user, dialog, title, submit } = await openDialog()

  fireEvent.change(title, { target: { value } })
  await user.click(submit)

  expect(await dialog.findByText(error)).toBeVisible()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('locks the form during PATCH and keeps the edited title when permission is denied', async () => {
  let resolveResponse: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    resolveResponse = resolve
  })
  const fetchMock = vi.fn(() => response)
  vi.stubGlobal('fetch', fetchMock)
  const { user, dialog, title, submit } = await openDialog()
  const form = submit.closest('form')!

  fireEvent.change(title, { target: { value: '  Project plan  ' } })
  fireEvent.submit(form)
  fireEvent.submit(form)
  await waitFor(() => expect(title).toHaveAttribute('readonly'))
  expect(submit).toBeDisabled()
  expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: 'Rename board' })).toBeVisible()
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
    `/api/boards/${board.id}`,
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ title: 'Project plan' }) }),
  )

  resolveResponse(new Response(null, { status: 403 }))
  expect(await dialog.findByRole('alert')).toHaveTextContent('You do not have permission')
  expect(title).toHaveValue('  Project plan  ')
  expect(submit).toBeEnabled()
})

it('clears the request error when the title is edited after a failed PATCH', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 403 }))
  vi.stubGlobal('fetch', fetchMock)
  const { user, dialog, title, submit } = await openDialog()

  await user.clear(title)
  await user.type(title, 'January release')
  await user.click(submit)
  expect(await dialog.findByRole('alert')).toHaveTextContent('You do not have permission')

  await user.type(title, ' plan')

  await waitFor(() => expect(dialog.queryByRole('alert')).not.toBeInTheDocument())
  expect(title).toHaveValue('January release plan')
  expect(submit).toBeEnabled()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it.each([
  { status: 429, code: 'RATE_LIMITED', message: 'Too many changes. Please try again later.' },
  { status: 403, code: 'ui:boards.title', message: 'Something went wrong. Please try again.' },
  { status: 404, code: null, message: 'Not found, or you do not have access.' },
  { status: 404, code: 'UNKNOWN_BOARD', message: 'Not found, or you do not have access.' },
])(
  'uses the localized error for status $status and code $code',
  async ({ status, code, message }) => {
    const response =
      code === null
        ? new Response(null, { status })
        : Response.json(
            { type: 'about:blank', title: 'Server message', status, code },
            {
              status,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          )
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    const { user, dialog, title, submit } = await openDialog()

    fireEvent.change(title, { target: { value: 'January release' } })
    await user.click(submit)

    expect(await dialog.findByRole('alert')).toHaveTextContent(message)
    expect(title).toHaveValue('January release')
  },
)
