import type { Workspace } from '@fanera/contracts'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '@/shared/config/routes'
import { i18n } from '@/shared/lib/i18n'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'

const team = {
  id: '2841e293-0869-456f-a9f1-633f7b6218d4',
  name: 'Fanera Team',
  myRole: 'owner',
  createdAt: '2026-12-09T12:00:00Z',
} satisfies Workspace

const design = {
  id: '7cd3db92-6f7a-4812-9ef7-238697410e56',
  name: 'Design',
  myRole: 'viewer',
  createdAt: '2026-12-10T12:00:00Z',
} satisfies Workspace

function stubWorkspacesResponse(workspaces: Workspace[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path === '/api/workspaces') return Response.json({ items: workspaces })
      throw new Error(`Unexpected request: ${path}`)
    }),
  )
}

function renderSwitcher(
  initialPath: string,
  currentWorkspaceId?: string,
  onCreateWorkspace = vi.fn(),
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const element = (
    <WorkspaceSwitcher
      userId="user"
      currentWorkspaceId={currentWorkspaceId}
      onCreateWorkspace={onCreateWorkspace}
    />
  )
  const router = createMemoryRouter(
    [
      { path: routes.root, element },
      { path: routes.workspaceBoards, element },
      { path: routes.board, element },
    ],
    { initialEntries: [initialPath] },
  )

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  return { router, onCreateWorkspace }
}

beforeEach(async () => {
  await i18n.changeLanguage('ru')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('WorkspaceSwitcher', () => {
  it('показывает текущее пространство и переключается на другое через меню', async () => {
    stubWorkspacesResponse([team, design])
    const user = userEvent.setup()
    const { router } = renderSwitcher(`/w/${team.id}`, team.id)

    await user.click(await screen.findByRole('button', { name: team.name }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByRole('menuitem', { name: team.name })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(within(menu).getByRole('menuitem', { name: design.name })).not.toHaveAttribute(
      'aria-current',
    )

    await user.click(within(menu).getByRole('menuitem', { name: design.name }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/w/${design.id}`))
  })

  it('показывает общий заголовок без текущего пространства и открывает выбранное', async () => {
    stubWorkspacesResponse([team])
    const user = userEvent.setup()
    const { router } = renderSwitcher(routes.root)

    await user.click(screen.getByRole('button', { name: 'Пространства' }))
    await user.click(await screen.findByRole('menuitem', { name: team.name }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/w/${team.id}`))
  })

  it('показывает текущее пространство на странице доски по переданному id', async () => {
    stubWorkspacesResponse([team])
    renderSwitcher('/b/2d6d7df4-bedf-4f4a-9a9b-5066672e6e90', team.id)

    expect(await screen.findByRole('button', { name: team.name })).toBeVisible()
  })

  it('показывает ошибку загрузки, повторяет запрос и остаётся открытым', async () => {
    let requests = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path !== '/api/workspaces') throw new Error(`Unexpected request: ${path}`)
        requests += 1
        if (requests === 1) throw new TypeError('Network error')
        return Response.json({ items: [team] })
      }),
    )
    const user = userEvent.setup()
    renderSwitcher(routes.root)

    await user.click(screen.getByRole('button', { name: 'Пространства' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить пространства')
    await user.click(screen.getByRole('menuitem', { name: 'Повторить' }))

    expect(await screen.findByRole('menuitem', { name: team.name })).toBeVisible()
    expect(requests).toBe(2)
  })

  it('показывает загрузку и пустое состояние, а пункт создания вызывает обработчик', async () => {
    let resolveResponse: ((response: Response) => void) | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveResponse = resolve
          }),
      ),
    )
    const user = userEvent.setup()
    const { onCreateWorkspace } = renderSwitcher(routes.root)

    await user.click(screen.getByRole('button', { name: 'Пространства' }))
    expect(await screen.findByText('Загрузка рабочих пространств')).toBeVisible()
    resolveResponse?.(Response.json({ items: [] }))
    expect(await screen.findByText('Пока нет рабочих пространств')).toBeVisible()

    await user.click(screen.getByRole('menuitem', { name: 'Создать пространство' }))
    expect(onCreateWorkspace).toHaveBeenCalledOnce()
  })
})
