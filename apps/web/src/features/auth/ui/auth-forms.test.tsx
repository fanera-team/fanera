import { PROBLEM_CONTENT_TYPE, PROBLEM_TYPE } from '@fanera/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, getAccessToken } from '@/shared/api'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { i18n } from '@/shared/lib/i18n'
import { LoginForm } from './LoginForm'
import { RegisterForm } from './RegisterForm'
import { currentUserQueryKey } from '@/entities/user'

const credentials = { email: 'anna@example.com', password: 'test-password' }

function problemResponse(
  status: number,
  title: string,
  code: string,
  headers: Record<string, string> = {},
) {
  return Response.json(
    { type: PROBLEM_TYPE, title, status, code },
    { status, headers: { ...headers, 'Content-Type': PROBLEM_CONTENT_TYPE } },
  )
}

function renderForm(form: ReactElement) {
  const queryClient = new QueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/login']}>{form}</MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}

function fillCredentials(email = credentials.email, password = credentials.password) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: password } })
}

beforeEach(async () => {
  await i18n.changeLanguage('ru')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  clearAccessToken()
  localStorage.clear()
  sessionStorage.clear()
})

it('блокирует регистрацию, пока отправляется вход, даже после перехода', async () => {
  let finishLogin!: (response: Response) => void
  const pendingLogin = new Promise<Response>((resolve) => {
    finishLogin = resolve
  })
  const fetchMock = vi.fn((path: string) =>
    path === '/api/auth/login' ? pendingLogin : Promise.resolve(Response.json(mockAuthResponse)),
  )
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  renderForm(
    <Routes>
      <Route path="/login" element={<LoginForm />} />
      <Route path="/register" element={<RegisterForm />} />
    </Routes>,
  )
  fillCredentials()
  await user.click(screen.getByRole('button', { name: 'Войти' }))
  await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
  await user.click(screen.getByRole('link', { name: 'Зарегистрироваться' }))
  expect(await screen.findByRole('heading', { name: 'Регистрация' })).toBeVisible()
  fillCredentials()
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Анна' } })

  const submit = screen.getByRole('button', { name: 'Зарегистрироваться' })
  expect(submit).toBeDisabled()
  fireEvent.submit(submit.closest('form')!)
  await user.click(submit)
  expect(fetchMock).toHaveBeenCalledOnce()

  finishLogin(problemResponse(401, 'Unauthorized', 'INVALID_CREDENTIALS'))
  await waitFor(() => expect(submit).toBeEnabled())
  await user.click(submit)
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
})

it.each(['2', 'Thu, 01 Jan 2026 00:00:02 GMT'])(
  'блокирует повторную отправку до срока Retry-After: %s',
  async (header) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const fetchMock = vi.fn(async () =>
      problemResponse(429, 'Too Many Requests', 'AUTH_RATE_LIMITED', { 'Retry-After': header }),
    )
    vi.stubGlobal('fetch', fetchMock)
    renderForm(
      <Routes>
        <Route path="/login" element={<LoginForm />} />
        <Route path="/register" element={<RegisterForm />} />
      </Routes>,
    )
    fillCredentials()
    const submit = screen.getByRole('button', { name: 'Войти' })
    const form = submit.closest('form')!

    await act(async () => {
      fireEvent.submit(form)
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Слишком много попыток')
    expect(submit).toBeDisabled()
    expect(submit).not.toHaveAttribute('aria-busy')

    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Зарегистрироваться' }))
    })
    const registerSubmit = screen.getByRole('button', { name: 'Зарегистрироваться' })
    expect(registerSubmit).toBeDisabled()
    expect(registerSubmit).not.toHaveAttribute('aria-busy')
    fillCredentials()
    fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Анна' } })

    await act(async () => {
      fireEvent.submit(registerSubmit.closest('form')!)
      await vi.advanceTimersByTimeAsync(1998)
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(registerSubmit).toBeDisabled()

    await act(async () => vi.advanceTimersByTimeAsync(2))
    expect(registerSubmit).toBeEnabled()
  },
)

describe('LoginForm', () => {
  it('показывает ошибки email и обязательного пароля без запроса', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderForm(<LoginForm />)
    fillCredentials('invalid', '')

    await userEvent.click(screen.getByRole('button', { name: 'Войти' }))

    expect(await screen.findByText('Укажите корректный адрес электронной почты')).toBeVisible()
    expect(screen.getByText('Обязательное поле')).toBeVisible()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    {
      status: 401,
      response: () => problemResponse(401, 'Unauthorized', 'INVALID_CREDENTIALS'),
      message: 'Неверный email или пароль',
    },
    {
      status: 503,
      response: () => new Response(null, { status: 503 }),
      message: 'Что-то пошло не так. Попробуйте ещё раз.',
    },
  ])('локализует ошибку HTTP $status', async ({ response, message }) => {
    const fetchMock = vi.fn(async () => response())
    vi.stubGlobal('fetch', fetchMock)
    renderForm(<LoginForm />)
    fillCredentials()

    await userEvent.click(screen.getByRole('button', { name: 'Войти' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(getAccessToken()).toBeNull()
  })

  it('локализует ошибку соединения', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderForm(<LoginForm />)
    fillCredentials()

    await userEvent.click(screen.getByRole('button', { name: 'Войти' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером')
  })
})

describe('RegisterForm', () => {
  it('проверяет имя после trim и минимальную длину пароля', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderForm(<RegisterForm />)
    fillCredentials(credentials.email, '1234567')
    fireEvent.change(screen.getByLabelText('Имя'), { target: { value: '   ' } })

    await userEvent.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

    expect(await screen.findByText('Обязательное поле')).toBeVisible()
    expect(screen.getByText('Минимальная длина пароля — 8 символов')).toBeVisible()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['EMAIL_ALREADY_EXISTS', 'Пользователь с таким email уже существует'],
    ['UNRECOGNIZED_CONFLICT', 'Что-то пошло не так. Попробуйте ещё раз.'],
  ])('локализует ошибку 409 с кодом %s', async (code, message) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => problemResponse(409, 'Conflict', code)),
    )
    renderForm(<RegisterForm />)
    fillCredentials()
    fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Анна' } })

    await userEvent.click(screen.getByRole('button', { name: 'Зарегистрироваться' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(getAccessToken()).toBeNull()
  })
})

it.each([
  {
    form: <LoginForm />,
    action: 'login',
    submitLabel: 'Войти',
    body: { ...credentials, password: 'x' },
  },
  {
    form: <RegisterForm />,
    action: 'register',
    submitLabel: 'Зарегистрироваться',
    body: { ...credentials, name: 'Анна' },
  },
])(
  'отправляет $action, блокирует повторный клик и хранит токен только в памяти',
  async ({ form, action, submitLabel, body }) => {
    let finishRequest!: (response: Response) => void
    const pendingRequest = new Promise<Response>((resolve) => {
      finishRequest = resolve
    })
    const fetchMock = vi.fn((_path: string, _init: RequestInit) => pendingRequest)
    vi.stubGlobal('fetch', fetchMock)
    const queryClient = renderForm(form)
    const user = userEvent.setup()
    fillCredentials(body.email, body.password)
    if ('name' in body) {
      fireEvent.change(screen.getByLabelText('Имя'), { target: { value: `  ${body.name}  ` } })
    }
    const localStorageLength = localStorage.length
    const sessionStorageLength = sessionStorage.length

    const submit = screen.getByRole('button', { name: submitLabel })
    await user.click(submit)
    await waitFor(() => expect(submit).toHaveAttribute('aria-busy', 'true'))
    expect(submit).toBeDisabled()
    await user.click(submit)
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `/api/auth/${action}`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual(body)

    finishRequest(Response.json(mockAuthResponse))
    await waitFor(() => expect(submit).toBeEnabled())
    expect(submit).not.toHaveAttribute('aria-busy')
    expect(queryClient.getQueryData(currentUserQueryKey)).toEqual(mockAuthResponse.user)
    expect(queryClient.getMutationCache().getAll()[0]?.state.data).toEqual(mockAuthResponse.user)
    expect(getAccessToken()).toBe(mockAuthResponse.accessToken)
    expect(localStorage.length).toBe(localStorageLength)
    expect(localStorage.getItem('fanera.locale')).toBe('ru')
    expect(sessionStorage.length).toBe(sessionStorageLength)
  },
)
