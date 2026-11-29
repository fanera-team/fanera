import type { Meta, StoryObj } from '@storybook/react-vite'
import { SaveStatusBadge } from './save-status-badge'

const meta = {
  title: 'Shared/UI/SaveStatusBadge',
  component: SaveStatusBadge,
  args: { state: 'saved' },
} satisfies Meta<typeof SaveStatusBadge>

export default meta
type Story = StoryObj<typeof meta>

export const AllStates: Story = {
  render: () => (
    <div className="bg-background gap-4 p-6 flex flex-wrap items-center">
      <SaveStatusBadge state="saved" />
      <SaveStatusBadge state="saving" />
      <SaveStatusBadge state="offline" />
      <SaveStatusBadge state="error" />
    </div>
  ),
}

export const Saved: Story = { args: { state: 'saved' } }
export const Saving: Story = { args: { state: 'saving' } }
export const Offline: Story = { args: { state: 'offline' } }
export const Error: Story = { args: { state: 'error' } }
