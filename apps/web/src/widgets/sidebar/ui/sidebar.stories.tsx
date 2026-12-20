import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'
import { workspaceKeys } from '@/entities/workspace'
import '@/shared/lib/i18n'
import { Sidebar } from './sidebar'

const storyUserId = 'story-user'
const storyWorkspaceId = '2841e293-0869-456f-a9f1-633f7b6218d4'

function createStoryQueryClient() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  })
  queryClient.setQueryData(workspaceKeys.list(storyUserId), {
    items: [
      {
        id: storyWorkspaceId,
        name: 'Fanera Team',
        myRole: 'owner',
        createdAt: '2026-12-09T12:00:00Z',
      },
    ],
  })
  return queryClient
}

function SidebarDemo({ initiallyPinned, width }: { initiallyPinned: boolean; width: number }) {
  const [open, setOpen] = useState(true)
  const [pinned, setPinned] = useState(initiallyPinned)
  const [queryClient] = useState(createStoryQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/w/${storyWorkspaceId}`]}>
        <div className="bg-background relative flex min-h-[640px]" style={{ width }}>
          <Sidebar
            open={open}
            pinned={pinned}
            onClose={() => setOpen(false)}
            onPinnedChange={setPinned}
            userId={storyUserId}
            className={pinned ? undefined : 'inset-y-0 left-0 absolute z-10'}
          />
          <div className="flex-1" />
        </div>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

const meta = {
  title: 'Widgets/Sidebar',
  component: Sidebar,
  args: {
    open: true,
    pinned: true,
    onClose: () => undefined,
    onPinnedChange: () => undefined,
    userId: storyUserId,
  },
} satisfies Meta<typeof Sidebar>

export default meta
type Story = StoryObj<typeof meta>

export const DesktopPinned: Story = {
  render: () => <SidebarDemo width={1440} initiallyPinned />,
}

export const TabletPinned: Story = {
  render: () => <SidebarDemo width={834} initiallyPinned />,
}

export const TabletOverlay: Story = {
  render: () => <SidebarDemo width={834} initiallyPinned={false} />,
}
