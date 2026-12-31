import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { Toaster } from '@/shared/components/ui'
import { i18n } from '@/shared/lib/i18n'
import type { ShareBoardPopoverProps, ShareLinkListItem } from '../model/share-board'
import { ShareBoardPopover } from './ShareBoardPopover'

const participants = [
  { userId: 'anna', name: 'Анна Волкова', role: 'owner' },
  { userId: 'max', name: 'Максим Смирнов-Александровский', role: 'editor' },
  { userId: 'irina', name: 'Ирина Попова', role: 'viewer' },
] satisfies ShareBoardPopoverProps['participants']

const exampleDate = (days: number) => new Date(Date.now() + days * 86_400_000)
const existingLinks: ShareLinkListItem[] = [
  { id: 'editor-link', role: 'editor', createdAt: exampleDate(-5), expiresAt: exampleDate(14) },
  { id: 'viewer-link', role: 'viewer', createdAt: exampleDate(-1), expiresAt: null },
]

interface ShareBoardStoryProps {
  role: ShareBoardPopoverProps['role']
  scenario: 'ready' | 'empty' | 'loading' | 'error' | 'creating' | 'revoking'
}

function ShareBoardStory({ role, scenario }: ShareBoardStoryProps) {
  const [items, setItems] = useState(scenario === 'empty' ? [] : existingLinks)
  const [status, setStatus] = useState<'ready' | 'loading' | 'error'>(
    scenario === 'loading' || scenario === 'error' ? scenario : 'ready',
  )
  const context = { boardId: 'design-review', userId: role, participants }
  const props: ShareBoardPopoverProps =
    role === 'owner'
      ? {
          ...context,
          role,
          linkManagement: {
            links:
              status === 'error'
                ? { status, onRetry: () => setStatus('ready') }
                : status === 'loading'
                  ? { status }
                  : { status, items },
            onCreateLink: async ({ role: linkRole, expirationDate }) => {
              await new Promise((resolve) =>
                setTimeout(resolve, scenario === 'creating' ? 20_000 : 100),
              )
              if (scenario === 'error') throw new TypeError('Storybook request failed')
              const link = {
                id: crypto.randomUUID(),
                role: linkRole,
                createdAt: new Date(),
                expiresAt: expirationDate ? new Date(`${expirationDate}T23:59:59.999`) : null,
              }
              setItems((current) => [...current, link])
              return {
                ...link,
                url: `https://fanera.example/invite/${link.id.repeat(5)}`,
              }
            },
            onRevokeLink: async (id) => {
              await new Promise((resolve) =>
                setTimeout(resolve, scenario === 'revoking' ? 20_000 : 100),
              )
              setItems((current) => current.filter((link) => link.id !== id))
            },
          },
        }
      : { ...context, role }

  return (
    <div className="flex justify-end">
      <ShareBoardPopover {...props} />
      <Toaster />
    </div>
  )
}

const meta = {
  title: 'Features/ShareBoard',
  component: ShareBoardStory,
  args: { role: 'owner', scenario: 'ready' },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ShareBoardStory>

export default meta
type Story = StoryObj<typeof meta>

const label = (key: string) => i18n.t(`shareBoard.${key}`, { ns: 'ui' })

async function openPanel(canvas: HTMLElement) {
  await userEvent.click(within(canvas).getByRole('button', { name: label('title') }))
  const page = within(canvas.ownerDocument.body)
  await page.findByRole('heading', { name: label('title') })
  return page
}

async function openConfirmation(canvas: HTMLElement) {
  const page = await openPanel(canvas)
  const [revokeLink] = page.getAllByRole('button', { name: new RegExp(`^${label('revoke')}.* ·`) })
  await userEvent.click(revokeLink)
  return within(await page.findByRole('dialog', { name: label('confirmRevoke') }))
}

export const Owner: Story = {
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement)
    await waitFor(() => expect(page.getByRole('button', { name: label('create') })).toBeVisible())
  },
}

export const Editor: Story = {
  args: { role: 'editor' },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement)
    await waitFor(() => expect(page.getByText(label('presenceOnly'))).toBeVisible())
    await expect(page.queryByRole('button', { name: label('create') })).not.toBeInTheDocument()
  },
}

export const Viewer: Story = { ...Editor, args: { role: 'viewer' } }

export const EmptyLinks: Story = {
  args: { scenario: 'empty' },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement)
    await waitFor(() => expect(page.getByText(label('noLinks'))).toBeVisible())
  },
}

export const Loading: Story = {
  args: { scenario: 'loading' },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement)
    await waitFor(() =>
      expect(page.getByRole('status', { name: label('linksLoading') })).toBeVisible(),
    )
  },
}

export const Error: Story = {
  args: { scenario: 'error' },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement)
    await waitFor(() => expect(page.getByRole('alert')).toHaveTextContent(label('linksError')))
  },
}

export const LinkCreated: Story = {
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement)
    await userEvent.click(page.getByRole('button', { name: label('create') }))
    await expect(await page.findByRole('textbox', { name: label('createdUrl') })).toBeVisible()
  },
}

export const Creating: Story = {
  args: { scenario: 'creating' },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement)
    const create = page.getByRole('button', { name: label('create') })
    await userEvent.click(create)
    await expect(create).toBeDisabled()
  },
}

export const RevokeConfirmation: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openConfirmation(canvasElement)
    await expect(dialog.getByRole('button', { name: label('revoke') })).toBeEnabled()
  },
}

export const Revoking: Story = {
  args: { scenario: 'revoking' },
  play: async ({ canvasElement }) => {
    const dialog = await openConfirmation(canvasElement)
    const confirm = dialog.getByRole('button', { name: label('revoke') })
    await userEvent.click(confirm)
    await expect(confirm).toBeDisabled()
  },
}

export const Overflow: Story = {
  ...Owner,
  render: (args) => (
    <div className="ml-auto w-full max-w-[320px]">
      <ShareBoardStory {...args} />
    </div>
  ),
  globals: { viewport: { value: 'mobile1', isRotated: false } },
}
