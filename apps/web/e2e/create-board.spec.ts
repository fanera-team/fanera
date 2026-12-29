import { expect, test } from '@playwright/test'
import {
  authResponseSchema,
  createBoardBodySchema,
  uuidSchema,
  type Board,
  type CreateBoardBody,
} from '@fanera/contracts'

const auth = authResponseSchema.parse({
  accessToken: 'e2e-access-token',
  expiresIn: 900,
  user: { id: '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345', name: 'E2E User', avatarUrl: null },
})
const workspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'
const workspace = {
  id: workspaceId,
  name: 'Fanera Team',
  myRole: 'editor',
  createdAt: '2026-12-09T12:00:00Z',
}

test.use({ locale: 'en-US' })

test('retries with the same key after a lost response and reopening the dialog', async ({
  page,
}) => {
  const stored = new Map<string, Board>()
  const submissions: { key: string; body: CreateBoardBody }[] = []
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ json: auth }))
  await page.route('**/api/workspaces', (route) => route.fulfill({ json: { items: [workspace] } }))
  await page.route('**/api/boards/*', (route) => {
    expect(route.request().method()).toBe('GET')
    const id = new URL(route.request().url()).pathname.split('/').pop()
    const board = [...stored.values()].find((item) => item.id === id)
    return board ? route.fulfill({ json: board }) : route.fulfill({ status: 404 })
  })
  await page.route(`**/api/workspaces/${workspaceId}/boards`, async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: { items: [...stored.values()], nextCursor: null } })
      return
    }

    expect(request.method()).toBe('POST')
    expect(await request.headerValue('Authorization')).toBe(`Bearer ${auth.accessToken}`)
    const key = uuidSchema.parse(await request.headerValue('Idempotency-Key'))
    const body = createBoardBodySchema.parse(request.postDataJSON())
    expect(request.postDataJSON()).toEqual({ title: 'Architecture' })
    submissions.push({ key, body })

    let board = stored.get(key)
    if (!board) {
      board = {
        id: crypto.randomUUID(),
        workspaceId,
        title: body.title,
        owner: auth.user,
        myRole: 'owner',
        updatedAt: '2026-12-17T12:00:00Z',
      }
      stored.set(key, board)
    }

    if (submissions.length === 1) {
      await route.abort('connectionreset')
      return
    }
    await route.fulfill({ status: 201, json: board })
  })

  await page.goto(`/w/${workspaceId}`)
  await expect(
    page.getByRole('heading', { name: 'There are no boards in this workspace yet' }),
  ).toBeVisible()
  const trigger = page.getByRole('button', { name: 'Create board', exact: true })
  await page.getByRole('button', { name: 'Dark theme' }).click()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Create board' })
  const title = dialog.getByRole('textbox', { name: 'Board name' })
  const submit = dialog.getByRole('button', { name: 'Create', exact: true })
  await expect(title).toBeFocused()
  await title.fill('  Architecture  ')
  await submit.click()

  await expect(dialog.getByRole('alert')).toContainText('Could not reach the server')
  await expect(title).toHaveValue('  Architecture  ')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await trigger.click()
  await expect(title).toHaveValue('')
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await title.fill('Architecture')
  await submit.click()

  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  const row = page.getByRole('button', { name: /^Architecture/ })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText(auth.user.name)
  expect(submissions).toHaveLength(2)
  expect(submissions[1]).toEqual(submissions[0])
  expect(stored.size).toBe(1)

  await row.click()
  await expect(page).toHaveURL(`/b/${stored.get(submissions[0].key)?.id}`)
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeAttached()
})
