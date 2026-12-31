import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/shared/components/ui'
import '@/shared/lib/i18n'
import type { CreatedShareLink, ShareBoardPopoverProps } from '../model/share-board'
import { ShareBoardPopover } from './ShareBoardPopover'

const context = {
  boardId: 'board-1',
  userId: 'user-1',
  participants: [{ userId: 'user-1', name: 'Anna Petrova', role: 'owner' }],
} satisfies Pick<ShareBoardPopoverProps, 'boardId' | 'userId' | 'participants'>

const created: CreatedShareLink = {
  id: 'new',
  url: 'https://fanera.example/invite/story-only',
  role: 'editor',
  expiresAt: null,
}

function ownerProps() {
  return {
    ...context,
    role: 'owner',
    linkManagement: {
      links: {
        status: 'ready',
        items: [
          {
            id: 'one',
            role: 'viewer',
            createdAt: new Date('2026-12-01T10:00:00Z'),
            expiresAt: null,
          },
          {
            id: 'two',
            role: 'editor',
            createdAt: new Date('2026-12-04T10:00:00Z'),
            expiresAt: null,
          },
        ],
      },
      onCreateLink: vi.fn().mockResolvedValue(created),
      onRevokeLink: vi.fn().mockResolvedValue(undefined),
    },
  } satisfies ShareBoardPopoverProps
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

const shareButton = () => screen.getByRole('button', { name: 'Share' })
const createButton = () => screen.getByRole('button', { name: 'Create link' })
const urlField = () => screen.queryByRole('textbox', { name: 'New invitation link' })
const revokeEditorLink = () => screen.getByRole('button', { name: /^Revoke link · Editor/ })
const confirmation = () => within(screen.getByRole('dialog', { name: 'Revoke invitation link?' }))

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ShareBoardPopover', () => {
  it('открывается с клавиатуры, переводит фокус в панель и возвращает его по Escape', async () => {
    const user = userEvent.setup()
    render(<ShareBoardPopover {...ownerProps()} />)
    await user.tab()
    expect(shareButton()).toHaveFocus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Share' })).toHaveFocus())
    await user.tab()
    expect(screen.getByRole('button', { name: /^Revoke link · Viewer/ })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Share' })).not.toBeInTheDocument()
    await waitFor(() => expect(shareButton()).toHaveFocus())
  })

  it.each(['editor', 'viewer'] as const)('показывает %s только присутствующих', async (role) => {
    const user = userEvent.setup()
    render(<ShareBoardPopover {...context} role={role} />)
    await user.click(shareButton())
    expect(screen.getByText('Anna Petrova')).toBeVisible()
    expect(screen.queryByText('Owner')).not.toBeInTheDocument()
    expect(screen.queryByText('Invitation links')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create link' })).not.toBeInTheDocument()
  })

  it('создаёт ссылку с выбранной ролью и датой и убирает адрес только после успешного копирования', async () => {
    const user = userEvent.setup()
    const clipboard = deferred<void>()
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockReturnValue(clipboard.promise)
    const success = vi.spyOn(toast, 'success').mockImplementation(() => 0)
    const props = ownerProps()
    render(<ShareBoardPopover {...props} />)
    await user.click(shareButton())
    expect(screen.getByText('The addresses of existing links cannot be retrieved.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('New link role'), 'editor')
    fireEvent.change(screen.getByLabelText('Expiration'), { target: { value: '2099-12-31' } })
    await user.click(createButton())
    expect(props.linkManagement.onCreateLink).toHaveBeenCalledWith({
      role: 'editor',
      expirationDate: '2099-12-31',
    })
    expect(urlField()).toHaveValue(created.url)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(write).toHaveBeenCalledWith(created.url)
    expect(success).not.toHaveBeenCalled()
    expect(urlField()).toHaveValue(created.url)
    await act(() => clipboard.resolve(undefined))
    expect(success).toHaveBeenCalledOnce()
    expect(urlField()).not.toBeInTheDocument()
    expect(screen.getByText('Invitation link copied.')).toHaveFocus()
  })

  it.each(['denied', 'unavailable'])(
    'сохраняет адрес для ручного копирования при ошибке %s',
    async (reason) => {
      const user = userEvent.setup()
      const writeText = vi.spyOn(navigator.clipboard, 'writeText')
      writeText.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
      const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
      if (reason === 'unavailable') {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
      }
      try {
        const errorToast = vi.spyOn(toast, 'error').mockImplementation(() => 0)
        const success = vi.spyOn(toast, 'success').mockImplementation(() => 0)
        render(<ShareBoardPopover {...ownerProps()} />)
        await user.click(shareButton())
        await user.click(createButton())
        await user.click(screen.getByRole('button', { name: 'Copy' }))
        expect(errorToast).toHaveBeenCalledOnce()
        expect(success).not.toHaveBeenCalled()
        expect(urlField()).toHaveValue(created.url)
        expect(urlField()).toHaveFocus()
      } finally {
        if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
      }
    },
  )

  it('не показывает поздний результат после закрытия и блокирует повторную отправку до ответа', async () => {
    const user = userEvent.setup()
    const request = deferred<CreatedShareLink>()
    const props = ownerProps()
    props.linkManagement.onCreateLink.mockReturnValue(request.promise)
    render(<ShareBoardPopover {...props} />)
    await user.click(shareButton())
    await user.dblClick(createButton())
    expect(createButton()).toBeDisabled()
    expect(props.linkManagement.onCreateLink).toHaveBeenCalledOnce()
    await user.keyboard('{Escape}')
    await user.click(shareButton())
    expect(createButton()).toBeDisabled()
    await act(() => request.resolve(created))
    expect(createButton()).toBeEnabled()
    expect(urlField()).not.toBeInTheDocument()
  })

  it.each(['close', 'board', 'account', 'role'])(
    'очищает созданный адрес при изменении %s',
    async (change) => {
      const user = userEvent.setup()
      const props = ownerProps()
      const { rerender } = render(<ShareBoardPopover {...props} />)
      await user.click(shareButton())
      await user.click(createButton())
      expect(urlField()).toHaveValue(created.url)

      if (change === 'close') {
        await user.keyboard('{Escape}')
      } else if (change === 'role') {
        rerender(<ShareBoardPopover {...context} role="editor" />)
        expect(screen.getByText('Anna Petrova')).toBeVisible()
        expect(screen.queryByRole('button', { name: 'Create link' })).not.toBeInTheDocument()
        rerender(<ShareBoardPopover {...props} />)
      } else {
        const nextScope = change === 'board' ? { boardId: 'board-2' } : { userId: 'user-2' }
        rerender(<ShareBoardPopover {...props} {...nextScope} />)
      }

      if (change !== 'role') await user.click(shareButton())
      expect(createButton()).toBeEnabled()
      expect(urlField()).not.toBeInTheDocument()
    },
  )

  it('отзывает выбранную ссылку только после подтверждения и блокирует повтор', async () => {
    const user = userEvent.setup()
    const request = deferred<void>()
    const props = ownerProps()
    props.linkManagement.onRevokeLink.mockReturnValue(request.promise)
    const { rerender } = render(<ShareBoardPopover {...props} />)
    await user.click(shareButton())
    await user.click(revokeEditorLink())
    await user.click(confirmation().getByRole('button', { name: 'Cancel' }))
    expect(props.linkManagement.onRevokeLink).not.toHaveBeenCalled()
    await waitFor(() => expect(revokeEditorLink()).toHaveFocus())
    await user.click(revokeEditorLink())
    const confirmButton = confirmation().getByRole('button', { name: 'Revoke' })
    await user.dblClick(confirmButton)
    expect(confirmButton).toBeDisabled()
    expect(props.linkManagement.onRevokeLink).toHaveBeenCalledExactlyOnceWith('two')
    rerender(
      <ShareBoardPopover
        {...props}
        linkManagement={{
          ...props.linkManagement,
          links: { status: 'ready', items: props.linkManagement.links.items.slice(0, 1) },
        }}
      />,
    )
    await act(() => request.resolve(undefined))
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Revoke invitation link?' }),
      ).not.toBeInTheDocument(),
    )
    expect(screen.queryByRole('button', { name: /^Revoke link · Editor/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Revoke link · Viewer/ })).toBeVisible()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Share' })).toHaveFocus())
  })

  it('отображает загрузку, предлагает повторить загрузку при ошибке и показывает пустой список', async () => {
    const user = userEvent.setup()
    const props = ownerProps()
    const onRetry = vi.fn()
    const { rerender } = render(
      <ShareBoardPopover
        {...props}
        linkManagement={{ ...props.linkManagement, links: { status: 'loading' } }}
      />,
    )
    await user.click(shareButton())
    expect(screen.getByRole('status', { name: 'Loading invitation links' })).toBeVisible()
    rerender(
      <ShareBoardPopover
        {...props}
        linkManagement={{ ...props.linkManagement, links: { status: 'error', onRetry } }}
      />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load invitation links.')
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledOnce()
    rerender(
      <ShareBoardPopover
        {...props}
        linkManagement={{ ...props.linkManagement, links: { status: 'ready', items: [] } }}
      />,
    )
    expect(screen.getByText('No active links.')).toBeVisible()
  })

  it('проверяет дату и сохраняет выбранную роль для повтора после ошибки', async () => {
    const user = userEvent.setup()
    const props = ownerProps()
    props.linkManagement.onCreateLink.mockRejectedValueOnce(new Error('Unavailable'))
    render(<ShareBoardPopover {...props} />)
    await user.click(shareButton())
    const role = screen.getByLabelText('New link role')
    const expiration = screen.getByLabelText('Expiration')
    await user.selectOptions(role, 'editor')
    fireEvent.change(expiration, { target: { value: '2000-01-01' } })
    await user.click(createButton())
    expect(screen.getByText('Choose today or a later date.')).toBeVisible()
    expect(props.linkManagement.onCreateLink).not.toHaveBeenCalled()
    fireEvent.change(expiration, { target: { value: '' } })
    await user.click(createButton())
    expect(screen.getByRole('alert')).toHaveTextContent('Could not create the invitation link.')
    expect(role).toHaveValue('editor')
    await user.click(createButton())
    expect(urlField()).toHaveValue(created.url)
  })

  it('не отправляет незаполненную дату как бессрочную ссылку', async () => {
    const user = userEvent.setup()
    const props = ownerProps()
    render(<ShareBoardPopover {...props} />)
    await user.click(shareButton())
    const dateInput = screen.getByLabelText<HTMLInputElement>('Expiration')
    vi.spyOn(dateInput.validity, 'badInput', 'get').mockReturnValue(true)

    await user.click(createButton())

    expect(screen.getByText('Enter a valid value')).toBeVisible()
    expect(dateInput).toHaveFocus()
    expect(props.linkManagement.onCreateLink).not.toHaveBeenCalled()
  })
})
