import type { Meta, StoryObj } from '@storybook/react-vite'
import { useTranslation } from 'react-i18next'
import { BoardRow } from './board-row'

type BoardRowStoryArgs = {
  titleKey: string
  metaKey: string
  peopleKey: string
}

type Story = StoryObj<BoardRowStoryArgs>

function BoardRowStory({ titleKey, metaKey, peopleKey }: BoardRowStoryArgs) {
  const { t } = useTranslation('ui')

  return (
    <BoardRow
      title={t(titleKey)}
      meta={t(metaKey)}
      people={t(peopleKey)}
      onOpen={() => undefined}
    />
  )
}

const meta = {
  title: 'Shared/UI/BoardRow',
  component: BoardRow,
} satisfies Meta<typeof BoardRow>

export default meta

export const Base: Story = {
  render: () => (
    <BoardRowStory
      titleKey="stories.boardRow.baseTitle"
      metaKey="stories.boardRow.baseMeta"
      peopleKey="stories.boardRow.basePeople"
    />
  ),
}

export const Alternate: Story = {
  render: () => (
    <BoardRowStory
      titleKey="stories.boardRow.alternateTitle"
      metaKey="stories.boardRow.alternateMeta"
      peopleKey="stories.boardRow.alternatePeople"
    />
  ),
}

function AllVariantsStory() {
  return (
    <div className="gap-3 w-155.5 flex max-w-full flex-col">
      <BoardRowStory
        titleKey="stories.boardRow.baseTitle"
        metaKey="stories.boardRow.baseMeta"
        peopleKey="stories.boardRow.basePeople"
      />
      <BoardRowStory
        titleKey="stories.boardRow.alternateTitle"
        metaKey="stories.boardRow.alternateMeta"
        peopleKey="stories.boardRow.alternatePeople"
      />
    </div>
  )
}

export const AllVariants: Story = {
  render: () => <AllVariantsStory />,
}
