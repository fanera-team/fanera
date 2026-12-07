import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Input, Switch } from '@/shared/components/ui'

/** Превью общих компонентов: кнопки, поле, переключатели. */
export function ComponentsShowcase() {
  const { t } = useTranslation('ui')
  const [checked, setChecked] = useState(false)
  const [switched, setSwitched] = useState(false)

  return (
    <section className="mt-6 gap-6 flex flex-col">
      <div className="gap-3 flex flex-wrap">
        <Button>{t('stories.button.createBoard')}</Button>
        <Button variant="secondary">{t('stories.button.add')}</Button>
        <Button variant="outline">{t('stories.button.cancel')}</Button>
        <Button variant="destructive">{t('stories.button.delete')}</Button>
      </div>

      <label className="max-w-sm gap-2 text-sm flex flex-col">
        {t('stories.field.boardDescription')}
        <Input placeholder={t('stories.field.boardDescription')} />
      </label>

      <div className="gap-6 flex flex-wrap items-center">
        <label className="gap-2 text-sm flex items-center">
          <Checkbox checked={checked} onCheckedChange={(value) => setChecked(value === true)} />
          {t('stories.field.selectAll')}
        </label>
        <label className="gap-2 text-sm flex items-center">
          <Switch checked={switched} onCheckedChange={setSwitched} />
          {t('stories.overlays.showGrid')}
        </label>
      </div>
    </section>
  )
}
