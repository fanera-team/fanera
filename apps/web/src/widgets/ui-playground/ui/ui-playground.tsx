import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs } from '@/shared/components/ui'
import { BoardControlsShowcase } from './board-controls-showcase'
import { ComponentsShowcase } from './components-showcase'

type PreviewTab = 'board' | 'components'

export function UiPlayground() {
  const { t } = useTranslation('ui')
  const [tab, setTab] = useState<PreviewTab>('board')

  return (
    <div className="max-w-6xl gap-4 p-4 md:p-6 mx-auto flex w-full flex-col">
      <h1 className="text-foreground text-2xl font-semibold">{t('showcase.title')}</h1>
      <Tabs
        value={tab}
        onValueChange={setTab}
        label={t('showcase.tabsLabel')}
        options={[
          { value: 'board', label: t('showcase.boardTab'), content: <BoardControlsShowcase /> },
          {
            value: 'components',
            label: t('showcase.componentsTab'),
            content: <ComponentsShowcase />,
          },
        ]}
      />
    </div>
  )
}
