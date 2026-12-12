import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { CreateWorkspaceDialog } from './CreateWorkspaceDialog'

beforeEach(async () => {
  await i18n.changeLanguage('ru')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it.each([
  { name: '   ', error: 'Обязательное поле' },
  { name: 'А'.repeat(101), error: 'Максимальная длина — 100 символов' },
])('показывает локализованную ошибку «$error» без отправки запроса', async ({ name, error }) => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CreateWorkspaceDialog userId="user" />
    </QueryClientProvider>,
  )

  await user.click(screen.getByRole('button', { name: 'Создать пространство' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Создать пространство' }))
  fireEvent.change(dialog.getByRole('textbox', { name: 'Название пространства' }), {
    target: { value: name },
  })
  await user.click(dialog.getByRole('button', { name: 'Создать' }))

  expect(await dialog.findByText(error)).toBeVisible()
  expect(fetchMock).not.toHaveBeenCalled()
})
