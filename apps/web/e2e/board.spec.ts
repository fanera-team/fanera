import { expect, test, type Locator, type Page } from '@playwright/test'
import { authResponseSchema, boardSchema } from '@fanera/contracts'

test.use({ locale: 'en-US', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })

const session = authResponseSchema.parse({
  accessToken: 'e2e-access-token',
  expiresIn: 900,
  user: {
    id: '3f2c7b5e-4a1d-4f89-8d21-7c8f10a2b345',
    name: 'E2E User',
    avatarUrl: null,
  },
})

const boardMetadata = boardSchema.parse({
  id: '00d771f2-4c28-4d24-8b05-299eb7ab6001',
  workspaceId: '2841e293-0869-456f-a9f1-633f7b6218d4',
  title: 'Demo board',
  owner: session.user,
  myRole: 'owner',
  updatedAt: '2026-12-09T12:00:00Z',
})

async function openBoard(page: Page, theme: 'light' | 'dark' = 'light') {
  await page.addInitScript((value) => localStorage.setItem('fanera-theme', value), theme)
  await page.route('**/api/auth/refresh', (route) => route.fulfill({ json: session }))
  await page.route('**/api/workspaces', (route) => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/boards/*', (route) => {
    if (route.request().method() !== 'GET') throw new Error('Unexpected board request')
    return route.fulfill({ json: boardMetadata })
  })
  await page.goto('/b/00d771f2-4c28-4d24-8b05-299eb7ab6001')
  if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Show grid' })).toBeChecked()
  const { x, y, width } = (await canvas.boundingBox())!
  return { canvas, x, y, width }
}

function chooseSticky(page: Page) {
  return page.getByRole('button', { name: 'Sticky note', exact: true }).click()
}

function editorOn(page: Page) {
  return page.getByRole('textbox', { name: 'Edit sticky note text' })
}

test('перемещает стикер и меняет размер от угла при зуме', async ({ page }) => {
  const { canvas, x: canvasX, y: canvasY } = await openBoard(page)
  await expect(canvas).toHaveCSS('cursor', /pointer-light\.svg/)
  await chooseSticky(page)
  await page.mouse.click(canvasX + 580, canvasY + 280)
  await editorOn(page).fill('Move me')
  await editorOn(page).press('Enter')
  await page.keyboard.press('v')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.getByText('125%')).toBeVisible()

  const note = page.getByRole('button', { name: 'Edit sticky note “Move me”' })
  const before = (await note.boundingBox())!
  const moveX = before.x + before.width / 2
  const moveY = before.y + before.height / 2
  await page.mouse.move(moveX, moveY)
  await expect(canvas).toHaveCSS('cursor', /move-light\.svg/)
  await page.mouse.down()
  await page.mouse.move(moveX + 80, moveY + 45, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await note.boundingBox())!.x).toBeCloseTo(before.x + 80)
  const moved = (await note.boundingBox())!
  expect(moved.x - before.x).toBeCloseTo(80)
  expect(moved.y - before.y).toBeCloseTo(45)

  // The placement tool must not start another note when a resize handle is pressed.
  await chooseSticky(page)
  const handle = page.locator('[data-resize-corner="nw"]')
  await expect(handle).toHaveCSS('cursor', /nwse-light\.svg/)
  const corner = (await handle.boundingBox())!
  const x = corner.x + corner.width / 2
  const y = corner.y + corner.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 50, y - 25, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => (await note.boundingBox())!.width).toBeCloseTo(moved.width + 50)
  const resized = (await note.boundingBox())!
  expect(resized.x - moved.x).toBeCloseTo(-50)
  expect(resized.y - moved.y).toBeCloseTo(-25)
  expect(resized.width - moved.width).toBeCloseTo(50)
  expect(resized.height - moved.height).toBeCloseTo(25)
  await expect
    .poll(() => pixelAt(canvas, resized.x - canvasX + 14, resized.y - canvasY + 14))
    .toEqual([255, 225, 116, 255])
  await expect(editorOn(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Edit sticky note/ })).toHaveCount(1)
})

function pixelAt(canvas: Locator, x: number, y: number) {
  return canvas.evaluate(
    (element: HTMLCanvasElement, { x, y }) =>
      Array.from(element.getContext('2d')!.getImageData(x, y, 1, 1).data),
    { x, y },
  )
}

async function dragWithMiddleButton(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y)
  await page.mouse.down({ button: 'middle' })
  await page.mouse.move(x + dx, y + dy, { steps: 4 })
}

test('сетка следует за панорамой и масштабом и пропускает клик по холсту', async ({ page }) => {
  const { canvas, x, y, width } = await openBoard(page)
  await expect.poll(async () => (await pixelAt(canvas, 40, 67))[3]).toBeGreaterThan(0)
  expect((await pixelAt(canvas, 42, 67))[3]).toBe(0)

  await dragWithMiddleButton(page, x + 400, y + 307, 13, 17)
  await expect.poll(async () => (await pixelAt(canvas, 53, 67))[3]).toBeGreaterThan(0)
  expect((await pixelAt(canvas, 40, 67))[3]).toBe(0)
  await page.mouse.up({ button: 'middle' })

  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.getByText('125%')).toBeVisible()
  const centerX = width / 2
  const gridLine = Math.round(centerX + (320 + 13 - centerX) * 1.25)
  await expect.poll(async () => (await pixelAt(canvas, gridLine, 63))[3]).toBeGreaterThan(0)
  expect((await pixelAt(canvas, gridLine + 50, 63))[3]).toBeGreaterThan(0)
  expect((await pixelAt(canvas, gridLine + 40, 63))[3]).toBe(0)

  const grid = page.getByRole('switch', { name: 'Show grid' })
  await grid.click()
  await expect(grid).not.toBeChecked()
  await expect.poll(async () => (await pixelAt(canvas, gridLine, 63))[3]).toBe(0)
  await grid.click()
  await expect(grid).toBeChecked()
  await expect.poll(async () => (await pixelAt(canvas, gridLine, 63))[3]).toBeGreaterThan(0)

  await chooseSticky(page)
  await page.mouse.click(x + 736, y + 400)
  await expect(editorOn(page)).toBeFocused()
})

test('стикер по клику сразу принимает ввод, сохраняет текст и отменяет правку', async ({
  page,
}) => {
  const { canvas, x, y } = await openBoard(page)
  const stickyTool = page.getByRole('button', { name: 'Sticky note', exact: true })
  const selectTool = page.getByRole('button', { name: 'Select', exact: true })
  await chooseSticky(page)
  await expect(stickyTool).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.click(x + 580, y + 280)
  const editor = editorOn(page)
  await expect(editor).toBeFocused()
  await expect(selectTool).toHaveAttribute('aria-pressed', 'true')
  await expect(stickyTool).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => pixelAt(canvas, 870, 570)).toEqual([255, 225, 116, 255])
  expect(await pixelAt(canvas, 890, 570)).toEqual([0, 0, 0, 0])

  await page.keyboard.type('First line')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('Second line')
  await expect(editor).toHaveValue('First line\nSecond line')
  await page.keyboard.press('Enter')
  await expect(editor).toHaveCount(0)

  await page.mouse.dblclick(x + 630, y + 330)
  await expect(editor).toHaveValue('First line\nSecond line')
  await editor.fill('Discard this')
  await page.keyboard.press('Escape')
  await expect(editor).toHaveCount(0)
  await page.mouse.dblclick(x + 630, y + 330)
  await expect(editor).toHaveValue('First line\nSecond line')

  await editor.fill('Saved outside')
  await page.mouse.click(x + 1000, y + 350)
  await expect(editor).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit sticky note “Saved outside”' })).toHaveCount(
    1,
  )
  await expect(page.getByRole('button', { name: /^Edit sticky note/ })).toHaveCount(1)
})

test('обратное протягивание задаёт размеры, Escape отменяет жест, редактор следует за камерой', async ({
  page,
}) => {
  const { canvas, x, y } = await openBoard(page)
  await chooseSticky(page)
  await page.mouse.move(x + 900, y + 520)
  await page.mouse.down()
  await page.mouse.move(x + 650, y + 310)
  await expect.poll(async () => (await pixelAt(canvas, 670, 330))[3]).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect.poll(async () => (await pixelAt(canvas, 670, 330))[3]).toBe(0)
  await expect(editorOn(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Edit sticky note/ })).toHaveCount(0)

  await page.keyboard.press('s')
  await page.mouse.move(x + 900, y + 520)
  await page.mouse.down()
  await page.mouse.move(x + 650, y + 310)
  await page.mouse.up()
  const editor = editorOn(page)
  await expect(editor).toBeFocused()
  await expect.poll(() => pixelAt(canvas, 660, 320)).toEqual([255, 225, 116, 255])
  expect((await pixelAt(canvas, 630, 330))[3]).toBe(0)
  expect((await pixelAt(canvas, 910, 330))[3]).toBe(0)
  expect((await pixelAt(canvas, 670, 530))[3]).toBe(0)
  await editor.fill('Draft')
  const before = (await editor.boundingBox())!
  await dragWithMiddleButton(page, x + 850, y + 580, 53, 37)
  const afterPan = (await editor.boundingBox())!
  expect(afterPan.x - before.x).toBeCloseTo(53)
  expect(afterPan.y - before.y).toBeCloseTo(37)
  await page.mouse.up({ button: 'middle' })
  await page.mouse.wheel(0, -80)
  await expect.poll(async () => (await editor.boundingBox())!.width).toBeGreaterThan(afterPan.width)
  const afterZoom = (await editor.boundingBox())!
  const zoom = afterZoom.width / afterPan.width
  expect(afterZoom.x).toBeCloseTo(x + 903 + (afterPan.x - x - 903) * zoom, 1)
  expect(afterZoom.y).toBeCloseTo(y + 617 + (afterPan.y - y - 617) * zoom, 1)
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue('Draft')
})

for (const theme of ['light', 'dark'] as const) {
  test(`свойства и порядок перекрывающихся стикеров в теме ${theme}`, async ({ page }) => {
    const { canvas, x, y } = await openBoard(page, theme)
    const panel = page.getByRole('complementary', { name: 'Sticky note properties' })
    const editor = editorOn(page)
    await chooseSticky(page)
    await page.mouse.click(x + 480, y + 300)
    await editor.press('Enter')
    await chooseSticky(page)
    await page.mouse.click(x + 650, y + 260)
    await editor.press('Enter')
    const backgrounds = panel.getByRole('group', { name: 'Background' })
    const swatches = backgrounds.getByRole('button')
    await expect(swatches).toHaveCount(6)
    for (const [label, token] of Object.entries({
      Yellow: 'yellow',
      Pink: 'pink',
      Green: 'green',
      Blue: 'blue',
      Peach: 'peach',
      'Pale yellow': 'pale-yellow',
    })) {
      const color = await page.evaluate(
        (token) =>
          getComputedStyle(document.documentElement)
            .getPropertyValue('--sticky-' + token)
            .trim(),
        token,
      )
      const rgb = color.match(/[a-f\d]{2}/gi)?.map((hex) => parseInt(hex, 16))
      await expect(backgrounds.getByRole('button', { name: label, exact: true })).toHaveCSS(
        'background-color',
        'rgb(' + rgb?.join(', ') + ')',
      )
    }
    await backgrounds.getByRole('button', { name: 'Blue' }).click()
    await chooseSticky(page)
    await page.mouse.click(x + 600, y + 280)
    await editor.fill('Top')
    await editor.press('Enter')

    await backgrounds.getByRole('button', { name: 'Pink' }).click()
    await panel
      .getByRole('group', { name: 'Text color' })
      .getByRole('button', { name: 'Red' })
      .click()
    await panel.getByRole('button', { name: 'XL', exact: true }).click()
    await panel.getByRole('button', { name: 'Right', exact: true }).click()
    await panel.getByRole('button', { name: 'Bottom', exact: true }).click()
    await panel.getByRole('slider', { name: 'Opacity' }).press('Home')
    await expect(panel.getByRole('slider')).toHaveAttribute('aria-valuetext', '0%')
    await expect.poll(() => pixelAt(canvas, 670, 330)).toEqual([184, 221, 248, 255])
    await panel.getByRole('slider', { name: 'Opacity' }).press('End')
    await expect.poll(() => pixelAt(canvas, 670, 330)).toEqual([247, 201, 210, 255])

    await expect(panel.getByRole('button', { name: 'Bring forward' })).toBeDisabled()
    await panel.getByRole('button', { name: 'Send backward' }).click()
    await expect.poll(() => pixelAt(canvas, 670, 330)).toEqual([184, 221, 248, 255])
    expect(await pixelAt(canvas, 620, 350)).toEqual([247, 201, 210, 255])
    await panel.getByRole('button', { name: 'Send to back' }).click()
    await expect.poll(() => pixelAt(canvas, 620, 350)).toEqual([255, 225, 116, 255])
    await expect(panel.getByRole('button', { name: 'Send to back' })).toBeDisabled()
    await panel.getByRole('button', { name: 'Bring forward' }).click()
    await expect.poll(() => pixelAt(canvas, 620, 350)).toEqual([247, 201, 210, 255])
    expect(await pixelAt(canvas, 670, 330)).toEqual([184, 221, 248, 255])
    await panel.getByRole('button', { name: 'Bring to front' }).click()
    await expect.poll(() => pixelAt(canvas, 670, 330)).toEqual([247, 201, 210, 255])

    await page.mouse.dblclick(x + 850, y + 570)
    await expect(editor).toHaveValue('Top')
    await expect(editor).toHaveCSS('color', 'rgb(217, 45, 59)')
    await expect(editor).toHaveCSS('font-size', '24px')
    await expect(editor).toHaveCSS('text-align', 'right')
    const box = (await editor.boundingBox())!
    expect(box.y + box.height - y).toBeCloseTo(548)
  })
}

for (const [dx, dy] of [
  [150, 0],
  [0, -150],
  [-1, 150],
]) {
  test(`протягивание (${dx}, ${dy}) при 125% оставляет место под текст`, async ({ page }) => {
    const { canvas, x, y } = await openBoard(page)
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect(page.getByText('125%')).toBeVisible()
    await chooseSticky(page)
    await page.mouse.move(x + 700, y + 400)
    await page.mouse.down()
    await page.mouse.move(x + 700 + dx, y + 400 + dy)
    const left = dx < 0 ? 630 : 700
    const top = dy < 0 ? 250 : 400
    await expect
      .poll(async () => (await pixelAt(canvas, left + 60, top + 60))[3])
      .toBeGreaterThan(0)
    await page.mouse.up()
    const editor = editorOn(page)
    await expect(editor).toBeFocused()
    await editor.fill('A')
    await editor.press('Enter')
    const note = page.getByRole('button', { name: 'Edit sticky note “A”' })
    await expect
      .poll(() => note.boundingBox())
      .toEqual({
        x: x + left,
        y: y + top,
        width: Math.max(70, Math.abs(dx)),
        height: Math.max(70, Math.abs(dy)),
      })
  })
}

for (const reason of ['Escape', 'blur', 'pointercancel']) {
  test(reason + ' отменяет перемещение, чужой pointercancel игнорируется', async ({ page }) => {
    const { canvas, x, y } = await openBoard(page)
    await chooseSticky(page)
    await page.mouse.click(x + 600, y + 300)
    await editorOn(page).fill('Drag')
    await editorOn(page).press('Enter')
    await page.keyboard.press('v')
    const note = page.getByRole('button', { name: 'Edit sticky note “Drag”' })
    const before = (await note.boundingBox())!
    await expect.poll(() => pixelAt(canvas, 620, 320)).toEqual([255, 225, 116, 255])
    await page.mouse.move(x + 700, y + 400)
    await page.mouse.down()
    await page.mouse.move(x + 780, y + 400)
    await expect.poll(async () => (await note.boundingBox())!.x).toBe(before.x + 80)
    await page.evaluate(() =>
      window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 99 })),
    )
    await expect.poll(async () => (await note.boundingBox())!.x).toBe(before.x + 80)
    if (reason === 'Escape') await page.keyboard.press('Escape')
    else if (reason === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    else
      await page.evaluate(() =>
        window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })),
      )
    await page.mouse.up()
    await expect.poll(() => note.boundingBox()).toEqual(before)
  })
}

async function navigateToBoard(page: Page, id: string) {
  // Переход внутри SPA без перезагрузки (из каталога пока доступна только demo).
  await page.evaluate((id) => {
    history.pushState(null, '', '/b/' + id)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, id)
  await expect(page.locator('canvas')).toBeVisible()
}

test('доски изолированы, при возврате остаётся текст без выделения и редактора', async ({
  page,
}) => {
  const { x, y } = await openBoard(page)
  const firstId = new URL(page.url()).pathname.split('/').pop()!
  await chooseSticky(page)
  await page.mouse.click(x + 600, y + 300)
  await editorOn(page).fill('Board A')
  await editorOn(page).press('Enter')
  const noteA = page.getByRole('button', { name: 'Edit sticky note “Board A”' })
  await expect(noteA).toBeVisible()
  await page.mouse.dblclick(x + 650, y + 350)
  await expect(editorOn(page)).toBeFocused()
  await navigateToBoard(page, 'demo')
  await expect(noteA).toHaveCount(0)
  await expect(editorOn(page)).toHaveCount(0)
  await chooseSticky(page)
  await page.mouse.click(x + 600, y + 300)
  await editorOn(page).fill('Board B')
  await editorOn(page).press('Enter')
  const noteB = page.getByRole('button', { name: 'Edit sticky note “Board B”' })
  await expect(noteB).toBeVisible()
  await navigateToBoard(page, firstId)
  await expect(noteA).toBeVisible()
  await expect(noteB).toHaveCount(0)
  await expect(editorOn(page)).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Sticky note properties' })).toHaveCount(0)
})

test('перезагрузка страницы восстанавливает содержимое доски из IndexedDB', async ({ page }) => {
  const { x, y } = await openBoard(page)
  await chooseSticky(page)
  await page.mouse.click(x + 600, y + 300)
  await editorOn(page).fill('After reload')
  await editorOn(page).press('Enter')
  const note = page.getByRole('button', { name: 'Edit sticky note “After reload”' })
  await expect(note).toBeVisible()

  await page.reload()

  await expect(page.locator('canvas')).toBeVisible()
  await expect(note).toBeVisible()
})

test('после выхода второй пользователь не видит стикеры предыдущей сессии', async ({ page }) => {
  const { x, y } = await openBoard(page)
  const id = new URL(page.url()).pathname.split('/').pop()!
  await page.route('**/api/auth/logout', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      json: {
        ...session,
        user: { ...session.user, id: '93777d50-156f-42c6-a965-cc7c84d28230', name: 'Second user' },
      },
    }),
  )
  await chooseSticky(page)
  await page.mouse.click(x + 600, y + 300)
  await editorOn(page).fill('Private')
  await editorOn(page).press('Enter')
  const note = page.getByRole('button', { name: 'Edit sticky note “Private”' })
  await expect(note).toBeVisible()
  await page.getByRole('button', { name: 'User menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/login')
  await page.getByLabel('Email').fill('other@example.com')
  await page.getByLabel('Password', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('textbox', { name: 'Workspace name' })).toBeVisible()
  await navigateToBoard(page, id)
  await expect(note).toHaveCount(0)
})

test('возврат к началу протягивания сохраняет предпросмотр и создаёт минимальный стикер', async ({
  page,
}) => {
  const { canvas, x, y } = await openBoard(page)
  await chooseSticky(page)
  await page.mouse.move(x + 600, y + 300)
  await page.mouse.down()
  await page.mouse.move(x + 750, y + 450)
  await expect.poll(async () => (await pixelAt(canvas, 690, 390))[3]).toBeGreaterThan(0)
  await page.mouse.move(x + 600, y + 300)
  await expect.poll(async () => (await pixelAt(canvas, 690, 390))[3]).toBe(0)
  await expect.poll(async () => (await pixelAt(canvas, 625, 325))[3]).toBeGreaterThan(0)
  await page.mouse.up()
  await expect(editorOn(page)).toBeFocused()
  await editorOn(page).press('Enter')
  await expect
    .poll(() => page.getByRole('button', { name: 'Edit sticky note text' }).boundingBox())
    .toEqual({ x: x + 600, y: y + 300, width: 56, height: 56 })
})
