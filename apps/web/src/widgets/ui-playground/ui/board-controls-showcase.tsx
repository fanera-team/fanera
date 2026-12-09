import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BoardToolbar,
  BoardZoomControl,
  StickyColorPicker,
  type BoardTool,
  type StickyColor,
} from '@/shared/components/ui'

/**
 * Превью контролов доски без холста: сами контролы — общие компоненты, а доска
 * с холстом живёт на странице доски.
 */
export function BoardControlsShowcase() {
  const { t } = useTranslation('ui')
  const [activeTool, setActiveTool] = useState<BoardTool>('shape')
  const [color, setColor] = useState<StickyColor>('yellow')
  const [zoomPercent, setZoomPercent] = useState(100)

  return (
    <section className="mt-6 gap-4 flex flex-col">
      <p className="text-muted-foreground text-sm">{t('showcase.boardHint')}</p>

      <div className="gap-4 flex flex-wrap items-start">
        <BoardToolbar activeTool={activeTool} onToolChange={setActiveTool} />
        <StickyColorPicker selectedColor={color} onColorChange={setColor} />
        <BoardZoomControl
          zoomPercent={zoomPercent}
          onZoomIn={() => setZoomPercent((percent) => percent + 25)}
          onZoomOut={() => setZoomPercent((percent) => Math.max(percent - 25, 25))}
          onResetScale={() => setZoomPercent(100)}
        />
      </div>
    </section>
  )
}
