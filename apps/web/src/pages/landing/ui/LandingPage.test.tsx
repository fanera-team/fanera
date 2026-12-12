import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'
import { routes } from '@/shared/config/routes'
import { i18n } from '@/shared/lib/i18n'
import { LandingPage } from './LandingPage'

beforeAll(async () => {
  await i18n.changeLanguage('ru')
})

function renderLandingPage() {
  const router = createMemoryRouter(
    [
      { path: routes.root, element: <LandingPage /> },
      { path: routes.login, element: <div data-testid="login-page" /> },
      { path: routes.register, element: <div data-testid="register-page" /> },
    ],
    { initialEntries: [routes.root] },
  )

  render(<RouterProvider router={router} />)

  return router
}

describe('LandingPage', () => {
  it('показывает назначение, преимущества, начало работы и пример доски', () => {
    renderLandingPage()

    expect(
      screen.getByRole('heading', { level: 1, name: 'Совместные доски для команды' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Почему Fanera' })).toBeInTheDocument()
    expect(screen.getByText('В реальном времени')).toBeInTheDocument()
    expect(screen.getByText('Сохранение автоматически')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Как начать' })).toBeInTheDocument()
    expect(screen.getByText('Создайте доску')).toBeInTheDocument()
    expect(screen.getByText('Пригласите коллег')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Пример доски' })).toBeInTheDocument()
    expect(screen.getByText('План релиза')).toBeInTheDocument()
  })

  it('ведёт к регистрации по основной кнопке', async () => {
    const user = userEvent.setup()
    const router = renderLandingPage()

    await user.click(screen.getAllByRole('link', { name: 'Создать аккаунт' })[0])

    expect(await screen.findByTestId('register-page')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routes.register)
  })

  it('ведёт ко входу по кнопке входа', async () => {
    const user = userEvent.setup()
    const router = renderLandingPage()

    await user.click(screen.getAllByRole('link', { name: 'Войти' })[0])

    expect(await screen.findByTestId('login-page')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(routes.login)
  })
})
