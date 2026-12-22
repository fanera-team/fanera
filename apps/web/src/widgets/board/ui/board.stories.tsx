import type { Meta, StoryObj } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@/shared/lib/i18n'
import { BoardElements } from '@/entities/element'
import { currentUserQueryKey } from '@/entities/user'
import { mockAuthResponse } from '@/shared/api/test-fixtures'
import { Board } from './board'

const queryClient = new QueryClient()
queryClient.setQueryData(currentUserQueryKey, mockAuthResponse.user)

const meta = {
  title: 'Widgets/Board',
  component: Board,
} satisfies Meta<typeof Board>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <QueryClientProvider client={queryClient}>
      <div className="bg-background relative h-[640px] w-[960px]">
        <BoardElements boardId="demo">
          <Board className="inset-0 absolute" />
        </BoardElements>
      </div>
    </QueryClientProvider>
  ),
}
