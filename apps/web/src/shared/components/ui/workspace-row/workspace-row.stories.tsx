import type { Role } from '@fanera/contracts'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useTranslation } from 'react-i18next'
import { WorkspaceRow } from './workspace-row'

const INITIALS = {
  base: 'B',
  editor: 'E',
  viewer: 'V',
} as const

type WorkspaceRowStoryArgs = {
  nameKey: string
  metaKey: string
  role: Role
  initial: string
}

function WorkspaceRowStory({ nameKey, metaKey, role, initial }: WorkspaceRowStoryArgs) {
  const { t } = useTranslation('ui')

  return (
    <WorkspaceRow
      name={t(nameKey)}
      meta={t(metaKey)}
      role={role}
      initial={initial}
      onOpen={() => undefined}
    />
  )
}

const meta = {
  title: 'Shared/UI/WorkspaceRow',
  component: WorkspaceRow,
  args: {
    name: 'Workspace',
    role: 'owner',
    onOpen: () => undefined,
  },
} satisfies Meta<typeof WorkspaceRow>

export default meta

type Story = StoryObj<typeof meta>

export const Base: Story = {
  render: () => (
    <WorkspaceRowStory
      nameKey="stories.workspaceRow.baseName"
      metaKey="stories.workspaceRow.baseMeta"
      role="owner"
      initial={INITIALS.base}
    />
  ),
}

export const Editor: Story = {
  render: () => (
    <WorkspaceRowStory
      nameKey="stories.workspaceRow.editorName"
      metaKey="stories.workspaceRow.editorMeta"
      role="editor"
      initial={INITIALS.editor}
    />
  ),
}

export const Viewer: Story = {
  render: () => (
    <WorkspaceRowStory
      nameKey="stories.workspaceRow.viewerName"
      metaKey="stories.workspaceRow.viewerMeta"
      role="viewer"
      initial={INITIALS.viewer}
    />
  ),
}

function AllRolesStory() {
  return (
    <div className="w-150.5 gap-3 flex max-w-full flex-col">
      <WorkspaceRowStory
        nameKey="stories.workspaceRow.baseName"
        metaKey="stories.workspaceRow.baseMeta"
        role="owner"
        initial={INITIALS.base}
      />
      <WorkspaceRowStory
        nameKey="stories.workspaceRow.editorName"
        metaKey="stories.workspaceRow.editorMeta"
        role="editor"
        initial={INITIALS.editor}
      />
      <WorkspaceRowStory
        nameKey="stories.workspaceRow.viewerName"
        metaKey="stories.workspaceRow.viewerMeta"
        role="viewer"
        initial={INITIALS.viewer}
      />
    </div>
  )
}

export const AllRoles: Story = {
  render: () => <AllRolesStory />,
}
