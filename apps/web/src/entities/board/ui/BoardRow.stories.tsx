import type { Meta, StoryObj } from '@storybook/react-vite'
import { useTranslation } from 'react-i18next'
import { BoardRow } from './BoardRow'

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
  title: 'Entities/Board/BoardRow',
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

function CatalogStory() {
  const { t } = useTranslation('ui')

  return (
    <div className="max-w-280">
      <BoardRow
        variant="catalog"
        title={t('stories.boardRow.baseTitle')}
        meta={t('stories.boardRow.baseMeta')}
        owner={
          <>
            <span className="text-muted-foreground leading-4 block text-[11px]">
              {t('roles.owner')}
            </span>
            <span className="block">{t('stories.boardRow.catalogOwner')}</span>
          </>
        }
        onOpen={() => undefined}
      />
    </div>
  )
}

export const CatalogLight: Story = {
  globals: { theme: 'light' },
  render: () => <CatalogStory />,
}

export const CatalogDark: Story = {
  globals: { theme: 'dark' },
  render: () => <CatalogStory />,
}
