import { expect, test } from '@playwright/test'
import { authResponseSchema, PROBLEM_CONTENT_TYPE, PROBLEM_TYPE } from '@fanera/contracts'

const mockAuthResponse = authResponseSchema.parse({
  accessToken: 'e2e-access-token',
  expiresIn: 900,
  user: {
    id: '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345',
    name: 'Анна',
    avatarUrl: null,
  },
})

test.use({ locale: 'ru-RU' })

test('регистрация, восстановление сессии после перезагрузки и выход', async ({ page, context }) => {
  const cookie = 'rt=e2e-session'
  const cookieAttributes = 'Path=/api/auth; HttpOnly; SameSite=Lax'

  await page.route('**/api/auth/refresh', async (route) => {
    const headers = await route.request().allHeaders()
    if (!headers.cookie?.includes(cookie)) {
      await route.fulfill({ status: 401 })
      return
    }
    await route.fulfill({ json: mockAuthResponse })
  })
  await page.route('**/api/auth/register', async (route) => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({
      email: 'anna@example.com',
      name: mockAuthResponse.user.name,
      password: 'test-password',
    })
    await route.fulfill({
      status: 201,
      headers: { 'Set-Cookie': `${cookie}; ${cookieAttributes}` },
      json: mockAuthResponse,
    })
  })
  await page.route('**/api/auth/logout', async (route) => {
    expect(route.request().method()).toBe('POST')
    const headers = await route.request().allHeaders()
    expect(headers.cookie).toContain(cookie)
    await route.fulfill({
      status: 204,
      headers: { 'Set-Cookie': `rt=; Max-Age=0; ${cookieAttributes}` },
    })
  })
  await page.route('**/api/workspaces', (route) => route.fulfill({ json: { items: [] } }))

  await page.goto('/register')
  await expect(page.getByRole('banner')).toHaveCount(0)
  await page.getByLabel('Имя').fill(mockAuthResponse.user.name)
  await page.getByLabel('Email').fill('anna@example.com')
  await page.getByLabel('Пароль').fill('test-password')
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click()
  await expect(page).toHaveURL('/workspaces')
  await expect(page.getByRole('heading', { name: 'Рабочие пространства' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Пока нет рабочих пространств' })).toBeVisible()
  expect(await context.cookies()).toContainEqual(
    expect.objectContaining({ name: 'rt', httpOnly: true }),
  )

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Рабочие пространства' })).toBeVisible()
  await expect(page).toHaveURL('/workspaces')
  await page.getByRole('button', { name: 'Меню пользователя' }).click()
  await page.getByRole('menuitem', { name: 'Выйти' }).click()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  await expect(page.getByRole('banner')).toHaveCount(0)
  expect((await context.cookies()).some(({ name }) => name === 'rt')).toBe(false)
})

test('показывает ошибку 401 при входе с неверным паролем', async ({ page }) => {
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ status: 401 }))
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      status: 401,
      contentType: PROBLEM_CONTENT_TYPE,
      json: {
        type: PROBLEM_TYPE,
        title: 'Unauthorized',
        status: 401,
        code: 'INVALID_CREDENTIALS',
      },
    }),
  )

  await page.goto('/login')
  await page.getByLabel('Email').fill('anna@example.com')
  await page.getByLabel('Пароль').fill('wrong-password')
  await page.getByRole('button', { name: 'Войти' }).click()

  await expect(page.getByRole('alert')).toHaveText('Неверный email или пароль')
  await expect(page).toHaveURL('/login')
})

test('гость на корне видит лендинг и переходит к регистрации', async ({ page }) => {
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ status: 401 }))

  await page.goto('/')

  await expect(page).toHaveURL('/')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Совместные доски для команды' }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Почему Fanera' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Пример доски' })).toBeVisible()

  await page.getByRole('link', { name: 'Создать аккаунт' }).first().click()

  await expect(page).toHaveURL('/register')
  await expect(page.getByRole('heading', { name: 'Регистрация' })).toBeVisible()
})

test('гость на лендинге переходит ко входу', async ({ page }) => {
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ status: 401 }))

  await page.goto('/')

  await page.getByRole('link', { name: 'Войти' }).first().click()

  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
})

for (const path of [
  '/workspaces',
  '/w/2841e293-0869-456f-a9f1-633f7b6218d4',
  '/b/00d771f2-4c28-4d24-8b05-299eb7ab6001',
]) {
  test(`гость с ${path} перенаправляется на вход`, async ({ page }) => {
    await page.route('**/api/auth/refresh', (route) => route.fulfill({ status: 401 }))

    await page.goto(path)

    await expect(page).toHaveURL('/login')
    await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  })
}
