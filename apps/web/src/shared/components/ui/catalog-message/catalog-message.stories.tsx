import type { Meta, StoryObj } from '@storybook/react-vite'
import { useTranslation } from 'react-i18next'
import { Button } from '../button/button'
import { CatalogMessage } from './catalog-message'

const meta = {
  title: 'Shared/UI/CatalogMessage',
  component: CatalogMessage,
  args: {
    title: 'workspaces.emptyTitle',
    description: 'workspaces.emptyDescription',
    role: 'status',
  },
  render: function Render({ title, description, role, size }) {
    const { t } = useTranslation('ui')

    return (
      <div className="bg-card border-border rounded-lg border">
        <CatalogMessage title={t(title)} description={t(description)} role={role} size={size}>
          {role === 'alert' && (
            <Button type="button" variant="outline">
              {t('workspaces.retry')}
            </Button>
          )}
        </CatalogMessage>
      </div>
    )
  },
} satisfies Meta<typeof CatalogMessage>

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}

export const LoadError: Story = {
  args: {
    title: 'workspaces.errorTitle',
    description: 'workspaces.errorDescription',
    role: 'alert',
  },
}

export const BoardsError: Story = {
  args: {
    title: 'boards.errorTitle',
    description: 'boards.errorDescription',
    role: 'alert',
    size: 'l',
  },
}
