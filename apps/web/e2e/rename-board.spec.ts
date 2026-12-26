import { expect, test } from '@playwright/test'
import { authResponseSchema, boardSchema, updateBoardBodySchema } from '@fanera/contracts'

const auth = authResponseSchema.parse({
  accessToken: 'e2e-access-token',
  expiresIn: 900,
  user: { id: '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345', name: 'E2E User', avatarUrl: null },
})
const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
const board = boardSchema.parse({
  id: '2d6d7df4-bedf-4f4a-9a9b-5066672e6e90',
  workspaceId,
  title: 'Release plan',
  owner: { ...auth.user, name: 'Board owner' },
  myRole: 'editor',
  updatedAt: '2026-12-17T12:00:00Z',
})
const viewerBoard = boardSchema.parse({
  ...board,
  id: '7cd3db92-6f7a-4812-9ef7-238697410e56',
  title: 'Roadmap',
  myRole: 'viewer',
  updatedAt: '2026-12-17T12:05:00Z',
})

test.use({ locale: 'en-US' })

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ json: auth }))
  await page.route('**/api/workspaces', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: workspaceId,
            name: 'Fanera Team',
            myRole: 'viewer',
            createdAt: '2026-12-09T12:00:00Z',
          },
        ],
      },
    }),
  )
})

test('renames from the menu and retries a failed catalog refresh without another PATCH', async ({
  page,
}) => {
  let editedBoard = board
  let updates = 0
  let failNextRefresh = false
  const boardListPath = `/api/workspaces/${workspaceId}/boards`
  await page.route(`**${boardListPath}`, (route) => {
    if (failNextRefresh) {
      failNextRefresh = false
      return route.fulfill({ status: 503 })
    }
    const items = updates > 1 ? [editedBoard, viewerBoard] : [viewerBoard, editedBoard]
    return route.fulfill({ json: { items, nextCursor: null } })
  })
  await page.route(`**/api/boards/${board.id}`, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: editedBoard })
      return
    }
    updates += 1
    expect(request.method()).toBe('PATCH')
    expect(await request.headerValue('Authorization')).toBe(`Bearer ${auth.accessToken}`)
    const body = updateBoardBodySchema.parse(request.postDataJSON())
    expect(request.postDataJSON()).toEqual({ title: 'January release' })

    if (updates === 1) {
      await route.fulfill({ status: 503 })
      return
    }
    editedBoard = { ...board, title: body.title, updatedAt: '2026-12-17T12:10:00Z' }
    failNextRefresh = true
    await route.fulfill({ json: editedBoard })
  })

  await page.goto(`/w/${workspaceId}`)
  await expect(page.getByRole('button', { name: /^Roadmap/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Actions for Roadmap' })).toHaveCount(0)
  const trigger = page.getByRole('button', { name: 'Actions for Release plan' })
  await trigger.press('Enter')
  await page.getByRole('menuitem', { name: 'Rename' }).press('Enter')

  const dialog = page.getByRole('dialog', { name: 'Rename board' })
  const title = dialog.getByRole('textbox', { name: 'Board name' })
  const save = dialog.getByRole('button', { name: 'Save' })
  await expect(page).toHaveURL(`/w/${workspaceId}`)
  await expect(title).toBeFocused()
  await expect(title).toHaveValue(board.title)
  await expect(save).toBeDisabled()

  await title.fill('  January release  ')
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('Could not rename the board')
  await expect(title).toHaveValue('  January release  ')
  await save.click()

  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  await expect(page.getByRole('alert')).toContainText('Could not refresh the board list')
  await expect(page.getByRole('button', { name: /^Release plan/ })).toBeVisible()
  const [retryResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' && new URL(response.url()).pathname === boardListPath,
    ),
    page.getByRole('button', { name: 'Retry refreshing boards' }).click(),
  ])
  expect(retryResponse.ok()).toBe(true)

  const row = page.getByRole('button', { name: /^January release/ })
  await expect(row).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem').first()).toContainText(
    'January release',
  )
  await expect(page.getByRole('button', { name: /^Release plan/ })).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(updates).toBe(2)

  await row.click()
  await expect(page).toHaveURL(`/b/${board.id}`)
})

for (const width of [834, 1440]) {
  test(`keeps the rename menu in view with a long board title at ${width}px`, async ({ page }) => {
    const title = 'W'.repeat(150)
    await page.setViewportSize({ width, height: 900 })
    await page.route(`**/api/workspaces/${workspaceId}/boards`, (route) =>
      route.fulfill({ json: { items: [{ ...board, title }], nextCursor: null } }),
    )

    await page.goto(`/w/${workspaceId}`)

    const trigger = page.getByRole('button', { name: `Actions for ${title}` })
    await expect(trigger).toBeInViewport({ ratio: 1 })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)

    await trigger.click()
    await page.getByRole('menuitem', { name: 'Rename' }).click()
    const dialog = page.getByRole('dialog', { name: 'Rename board' })
    await expect(dialog.getByRole('textbox', { name: 'Board name' })).toHaveValue(title)
  })
}
