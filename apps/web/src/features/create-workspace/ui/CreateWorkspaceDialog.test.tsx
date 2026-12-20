import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '@/shared/lib/i18n'
import { CreateWorkspaceDialog } from './CreateWorkspaceDialog'

beforeEach(async () => {
  await i18n.changeLanguage('ru')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderDialog() {
  function DialogHarness() {
    const { t } = useTranslation('ui')
    const [open, setOpen] = useState(false)

    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          {t('navigation.createSpace')}
        </button>
        <CreateWorkspaceDialog userId="user" open={open} onOpenChange={setOpen} />
      </>
    )
  }

  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <DialogHarness />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it.each([
  { name: '   ', error: 'Обязательное поле' },
  { name: 'А'.repeat(101), error: 'Максимальная длина — 100 символов' },
])('показывает локализованную ошибку «$error» без отправки запроса', async ({ name, error }) => {
  const fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  renderDialog()

  await user.click(screen.getByRole('button', { name: 'Создать пространство' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Создать пространство' }))
  fireEvent.change(dialog.getByRole('textbox', { name: 'Название пространства' }), {
    target: { value: name },
  })
  await user.click(dialog.getByRole('button', { name: 'Создать' }))

  expect(await dialog.findByText(error)).toBeVisible()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('убирает ошибку при правке и закрытии, сохраняя ключ повтора для того же имени', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Network error'))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  renderDialog()

  const trigger = screen.getByRole('button', { name: 'Создать пространство' })
  await user.click(trigger)
  const dialog = within(screen.getByRole('dialog', { name: 'Создать пространство' }))
  const name = dialog.getByRole('textbox', { name: 'Название пространства' })
  const submit = dialog.getByRole('button', { name: 'Создать' })

  await user.type(name, 'Команда')
  await user.click(submit)
  expect(await dialog.findByRole('alert')).toBeVisible()

  await user.type(name, ' ')
  expect(dialog.queryByRole('alert')).not.toBeInTheDocument()
  await user.click(submit)
  expect(await dialog.findByRole('alert')).toBeVisible()

  await user.click(dialog.getByRole('button', { name: 'Отмена' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await user.click(trigger)
  const reopened = within(screen.getByRole('dialog', { name: 'Создать пространство' }))
  expect(reopened.queryByRole('alert')).not.toBeInTheDocument()
  await user.click(reopened.getByRole('button', { name: 'Создать' }))
  expect(await reopened.findByRole('alert')).toBeVisible()

  const keys = fetchMock.mock.calls.map(([, request]) =>
    new Headers(request?.headers).get('Idempotency-Key'),
  )
  expect(keys[0]).toBeTruthy()
  expect(keys).toEqual([keys[0], keys[0], keys[0]])
})
