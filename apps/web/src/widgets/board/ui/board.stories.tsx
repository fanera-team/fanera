import type { Meta, StoryObj } from '@storybook/react-vite'
import '@/shared/lib/i18n'
import { Board } from './board'

const meta = {
  title: 'Widgets/Board',
  component: Board,
} satisfies Meta<typeof Board>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <div className="bg-background relative h-[640px] w-[960px]">
      <Board className="inset-0 absolute" />
    </div>
  ),
}
