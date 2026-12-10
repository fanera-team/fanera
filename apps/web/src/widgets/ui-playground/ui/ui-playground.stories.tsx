import type { Meta, StoryObj } from '@storybook/react-vite'
import '@/shared/lib/i18n'
import { UiPlayground } from './ui-playground'

const meta = {
  title: 'Widgets/UiPlayground',
  component: UiPlayground,
} satisfies Meta<typeof UiPlayground>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
