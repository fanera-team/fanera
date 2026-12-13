import { expect, test } from '@playwright/test'
import {
  authResponseSchema,
  createWorkspaceBodySchema,
  uuidSchema,
  type CreateWorkspaceBody,
  type Workspace,
} from '@fanera/contracts'

const auth = authResponseSchema.parse({
  accessToken: 'e2e-access-token',
  expiresIn: 900,
  user: { id: '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345', name: 'E2E User', avatarUrl: null },
})

test.use({ locale: 'en-US' })

test('после потери ответа повторяет тот же запрос и показывает одно новое пространство', async ({
  page,
}) => {
  const stored = new Map<string, Workspace>()
  const submissions: { key: string; body: CreateWorkspaceBody }[] = []
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ json: auth }))
  await page.route('**/api/workspaces', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ json: { items: [...stored.values()] } })
      return
    }

    expect(request.method()).toBe('POST')
    expect(await request.headerValue('Authorization')).toBe(`Bearer ${auth.accessToken}`)
    const key = uuidSchema.parse(await request.headerValue('Idempotency-Key'))
    const body = createWorkspaceBodySchema.parse(request.postDataJSON())
    expect(request.postDataJSON()).toEqual({ name: 'Fanera Team' })
    submissions.push({ key, body })

    let workspace = stored.get(key)
    if (!workspace) {
      workspace = {
        id: crypto.randomUUID(),
        name: body.name,
        createdAt: '2026-12-12T12:00:00Z',
        myRole: 'owner',
      }

      stored.set(key, workspace)
    }

    if (submissions.length === 1) {
      await route.abort('connectionreset')
      return
    }
    await route.fulfill({ status: 201, json: workspace })
  })

  await page.goto('/workspaces')
  await expect(page.getByRole('heading', { name: 'No workspaces yet' })).toBeVisible()
  await expect(page.getByRole('banner').getByRole('button', { name: 'Create space' })).toHaveCount(
    0,
  )
  const trigger = page.getByRole('main').getByRole('button', { name: 'Create space' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Create space' })
  const name = dialog.getByRole('textbox', { name: 'Workspace name' })
  const submit = dialog.getByRole('button', { name: 'Create', exact: true })
  await name.fill('  Fanera Team  ')
  await submit.click()

  await expect(dialog.getByRole('alert')).toContainText('Could not reach the server')
  await expect(name).toHaveValue('  Fanera Team  ')
  await submit.click()

  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: /Fanera Team/ })).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'No workspaces yet' })).toHaveCount(0)
  expect(submissions).toHaveLength(2)
  expect(submissions[1]).toEqual(submissions[0])
})
