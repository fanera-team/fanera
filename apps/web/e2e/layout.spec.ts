import { expect, test } from '@playwright/test'
import { authResponseSchema, boardListSchema, workspaceListSchema } from '@fanera/contracts'

test.use({ locale: 'en-US', colorScheme: 'light' })

const mockAuthResponse = authResponseSchema.parse({
  accessToken: 'e2e-access-token',
  expiresIn: 900,
  user: {
    id: '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345',
    name: 'E2E User',
    avatarUrl: null,
  },
})

const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
const mockWorkspaceList = workspaceListSchema.parse({
  items: [
    { id: workspaceId, name: 'Fanera Team', myRole: 'owner', createdAt: '2026-12-09T12:00:00Z' },
  ],
})

const boardId = '2d6d7df4-bedf-4f4a-9a9b-5066672e6e90'
const mockBoardList = boardListSchema.parse({
  items: [
    {
      id: boardId,
      title: 'Release plan',
      owner: mockAuthResponse.user,
      myRole: 'owner',
      updatedAt: '2026-12-09T12:00:00Z',
    },
  ],
  nextCursor: null,
})

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockAuthResponse),
    })
  })
  await page.route('**/api/workspaces', async (route) => {
    const headers = await route.request().allHeaders()
    expect(route.request().method()).toBe('GET')
    expect(headers.authorization).toBe(`Bearer ${mockAuthResponse.accessToken}`)
    await route.fulfill({ json: mockWorkspaceList })
  })
  await page.route(`**/api/workspaces/${workspaceId}/boards`, async (route) => {
    const headers = await route.request().allHeaders()
    expect(route.request().method()).toBe('GET')
    expect(headers.authorization).toBe(`Bearer ${mockAuthResponse.accessToken}`)
    await route.fulfill({ json: mockBoardList })
  })
})

test('после входа с корня открывается каталог воркспейсов с закреплённым Sidebar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')

  const sidebar = page.getByRole('complementary', { name: 'Navigation' })
  await expect(page).toHaveURL('/workspaces')
  await expect(sidebar).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible()
  await page.getByRole('button', { name: 'User menu' }).click()
  await expect(page.getByText(mockAuthResponse.user.name)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sidebar.getByRole('button', { name: 'Unpin sidebar' })).toBeVisible()

  await sidebar.getByRole('button', { name: 'Unpin sidebar' }).click()
  await expect(sidebar.getByRole('button', { name: 'Pin sidebar' })).toBeVisible()
  await sidebar.getByRole('button', { name: 'Pin sidebar' }).click()
  await expect(sidebar.getByRole('button', { name: 'Unpin sidebar' })).toBeVisible()

  await sidebar.getByRole('button', { name: 'Close sidebar' }).click()
  await expect(sidebar).toBeHidden()
  await page.getByRole('button', { name: 'Open sidebar' }).click()
  await expect(sidebar).toBeVisible()
})

test('на узком экране Sidebar открывается и закрывается поверх страницы', async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 900 })
  await page.goto('/workspaces')

  const sidebar = page.getByRole('complementary', { name: 'Navigation' })
  await expect(sidebar).toBeHidden()
  await page.getByRole('button', { name: 'Open sidebar' }).click()
  await expect(sidebar.getByRole('button', { name: 'Pin sidebar' })).toBeVisible()
  await sidebar.getByRole('button', { name: 'Close sidebar' }).click()
  await expect(sidebar).toBeHidden()
})

test('список воркспейсов доступен в обеих темах и открывает доски выбранного пространства', async ({
  page,
}) => {
  await page.goto('/workspaces')

  const row = page.getByRole('button', { name: /Fanera Team/ })
  const lightTheme = page.getByRole('button', { name: 'Light theme' })
  const darkTheme = page.getByRole('button', { name: 'Dark theme' })

  await expect(lightTheme).toHaveAttribute('aria-pressed', 'true')
  await expect(row).toBeVisible()
  await darkTheme.click()
  await expect(darkTheme).toHaveAttribute('aria-pressed', 'true')
  await expect(row).toBeVisible()

  await row.click()
  await expect(page).toHaveURL(`/w/${workspaceId}`)
  await expect(page.getByRole('heading', { name: 'Boards', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Release plan/ })).toBeVisible()
})

test('каталог досок открывается по прямой ссылке и сохраняет состояние Sidebar при переходе домой', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/w/${workspaceId}`)

  const sidebar = page.getByRole('complementary', { name: 'Navigation' })
  await expect(page.getByRole('heading', { name: 'Boards', exact: true })).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(sidebar).toBeVisible()
  await sidebar.getByRole('button', { name: 'Unpin sidebar' }).click()
  await sidebar.getByRole('button', { name: 'Home', exact: true }).click()

  await expect(page).toHaveURL('/workspaces')
  await expect(page.getByRole('heading', { name: 'Workspaces' })).toBeVisible()
  await expect(sidebar.getByRole('button', { name: 'Pin sidebar', exact: true })).toBeVisible()
})

test('доска использует общую навигацию и занимает свободную область окна', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/w/${workspaceId}`)

  const sidebar = page.getByRole('complementary', { name: 'Navigation' })
  const header = page.getByRole('banner')
  const openBoard = page.getByRole('button', { name: /^Release plan/ })
  const closeSidebar = sidebar.getByRole('button', { name: 'Close sidebar' })
  await closeSidebar.click()
  await openBoard.click()

  await expect(page).toHaveURL(`/b/${boardId}`)
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible()
  await expect(header).toBeVisible()
  await expect(sidebar).toBeHidden()

  const canvas = page.getByRole('main').locator('canvas')
  const { height: headerHeight } = (await header.boundingBox())!
  const fullWidth = { x: 0, y: headerHeight, width: 1440, height: 900 - headerHeight }
  await expect.poll(() => canvas.boundingBox()).toEqual(fullWidth)

  await page.getByRole('button', { name: 'Open sidebar' }).click()
  const { width: sidebarWidth } = (await sidebar.boundingBox())!
  const pinned = { ...fullWidth, x: sidebarWidth, width: fullWidth.width - sidebarWidth }
  await expect.poll(() => canvas.boundingBox()).toEqual(pinned)
  await closeSidebar.click()
  await expect.poll(() => canvas.boundingBox()).toEqual(fullWidth)
  await page.getByRole('button', { name: 'Open sidebar' }).click()

  await page.setViewportSize({ width: 1024, height: 700 })
  await expect
    .poll(() => canvas.boundingBox())
    .toEqual({
      ...pinned,
      width: 1024 - sidebarWidth,
      height: 700 - headerHeight,
    })

  await sidebar.getByRole('button', { name: 'Unpin sidebar' }).click()
  await expect
    .poll(() => canvas.boundingBox())
    .toEqual({
      ...fullWidth,
      width: 1024,
      height: 700 - headerHeight,
    })

  await page.goBack()
  await expect(page).toHaveURL(`/w/${workspaceId}`)
  await sidebar.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(page).toHaveURL('/workspaces')
  await expect(sidebar.getByRole('button', { name: 'Pin sidebar', exact: true })).toBeVisible()
})

test('неизвестный адрес открывает страницу 404 и остаётся в адресной строке', async ({ page }) => {
  await page.goto('/unknown-page')

  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(page).toHaveURL('/unknown-page')
})
