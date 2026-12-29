import { useId, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, BringToFront, SendToBack } from 'lucide-react'
import { Button } from '@/shared/components/ui'
import {
  STICKY_BACKGROUNDS,
  getStickyStyle,
  STICKY_FONT_SIZES,
  STICKY_TEXT_COLORS,
  getLayerDestination,
  moveBoardSticky,
  updateBoardElement,
  useElementsStore,
  useOptionalBoardDocument,
  type BoardSticky,
  type LayerMove,
} from '@/entities/element'

const panel =
  'border-border bg-card text-card-foreground shadow-sticky-panel pointer-events-auto rounded-xl border p-4'
const horizontalAlignments = ['left', 'center', 'right'] as const
const verticalAlignments = ['top', 'middle', 'bottom'] as const
const layerActions = [
  { move: 'back', Icon: SendToBack },
  { move: 'backward', Icon: ArrowDown },
  { move: 'forward', Icon: ArrowUp },
  { move: 'front', Icon: BringToFront },
] as const satisfies readonly { move: LayerMove; Icon: typeof ArrowDown }[]

interface StickySwatchesProps {
  label: string
  colors: Record<string, string>
  value: string
  onChange: (value: string) => void
}

export function StickySwatches({ label, colors, value, onChange }: StickySwatchesProps) {
  const { t } = useTranslation('ui')
  return (
    <fieldset>
      <legend className="text-xs font-medium mb-[9px]">{label}</legend>
      <div className="flex flex-wrap gap-[9px]">
        {Object.entries(colors).map(([name, color]) => (
          <button
            key={name}
            type="button"
            style={{ backgroundColor: color }}
            className="border-border aria-pressed:outline-ring focus-visible:outline-ring size-[26px] rounded-[5px] border outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 aria-pressed:outline aria-pressed:outline-2"
            aria-label={t('board.sticky.palette.' + name)}
            aria-pressed={value.toLowerCase() === color}
            title={t('board.sticky.palette.' + name)}
            onClick={() => onChange(color)}
          />
        ))}
      </div>
    </fieldset>
  )
}

interface StickyPropertiesProps {
  sticky: BoardSticky
  layerIndex: number
  lastLayerIndex: number
}

export function StickyProperties({ sticky, layerIndex, lastLayerIndex }: StickyPropertiesProps) {
  const { t } = useTranslation('ui')
  const store = useElementsStore()
  const document = useOptionalBoardDocument()
  const opacityId = useId()
  const { updateSticky, moveSticky } = store.getState()
  const update = (patch: Parameters<typeof updateSticky>[1]) => {
    if (document) updateBoardElement(document, sticky.id, patch)
    else updateSticky(sticky.id, patch)
  }
  const move = (layerMove: LayerMove) => {
    if (document) moveBoardSticky(document, sticky.id, layerMove)
    else moveSticky(sticky.id, layerMove)
  }
  const style = getStickyStyle(sticky.style)
  const opacity = Math.round((sticky.opacity ?? 1) * 100)

  return (
    <aside
      aria-label={t('board.sticky.properties')}
      className={
        panel +
        ' left-4 text-xs font-medium absolute top-1/2 z-10 h-[576px] max-h-[calc(100%_-_9rem)] w-[252px] max-w-[calc(100%_-_2rem)] -translate-y-1/2 overflow-auto'
      }
    >
      <div className="space-y-[15px]">
        <StickySwatches
          label={t('board.sticky.textColor')}
          colors={STICKY_TEXT_COLORS}
          value={style.color}
          onChange={(color) => update({ style: { color } })}
        />
        <StickySwatches
          label={t('board.sticky.background')}
          colors={STICKY_BACKGROUNDS}
          value={style.fill}
          onChange={(fill) => update({ style: { fill } })}
        />
        <div>
          <div className="mb-[9px]">{t('board.sticky.fontFamily')}</div>
          <p className="border-border bg-sticky-control h-9 px-3 flex items-center rounded-[7px] border text-[13px]">
            {style.fontFamily}
          </p>
        </div>
        <fieldset>
          <legend className="mb-[9px]">{t('board.sticky.fontSize')}</legend>
          <div className="gap-2 flex flex-wrap">
            {Object.entries(STICKY_FONT_SIZES).map(([label, fontSize]) => (
              <Button
                key={label}
                type="button"
                variant="sticky"
                size="sticky-font"
                aria-pressed={style.fontSize === fontSize}
                onClick={() => update({ style: { fontSize } })}
              >
                {t('board.sticky.fontSizes.' + label)}
              </Button>
            ))}
          </div>
        </fieldset>
        <section>
          <p className="mb-[9px]">{t('board.sticky.alignment')}</p>
          <div
            role="group"
            aria-label={t('board.sticky.horizontalAlign')}
            className="gap-2 flex flex-wrap"
          >
            {horizontalAlignments.map((textAlign) => (
              <Button
                key={textAlign}
                type="button"
                variant="sticky"
                size="sticky-alignment"
                aria-pressed={style.textAlign === textAlign}
                onClick={() => update({ style: { textAlign } })}
              >
                {t('board.sticky.align.' + textAlign)}
              </Button>
            ))}
          </div>
          <div
            role="group"
            aria-label={t('board.sticky.verticalAlign')}
            className="mt-2 gap-2 flex flex-wrap"
          >
            {verticalAlignments.map((verticalAlign) => (
              <Button
                key={verticalAlign}
                type="button"
                variant="sticky"
                size="sticky-alignment"
                aria-pressed={(sticky.verticalAlign ?? 'middle') === verticalAlign}
                onClick={() => update({ verticalAlign })}
              >
                {t('board.sticky.align.' + verticalAlign)}
              </Button>
            ))}
          </div>
        </section>
        <div>
          <label htmlFor={opacityId}>{t('board.sticky.opacity')}</label>
          <input
            id={opacityId}
            type="range"
            min={0}
            max={100}
            value={opacity}
            aria-valuetext={t('board.sticky.opacityValue', { value: opacity })}
            style={{ '--sticky-opacity-value': opacity + '%' } as CSSProperties}
            className="sticky-opacity h-6 mt-[7px] w-full"
            onChange={(event) => update({ opacity: event.currentTarget.valueAsNumber / 100 })}
          />
          <div
            aria-hidden="true"
            className="text-muted-foreground flex justify-between text-[10px]"
          >
            <span>0</span>
            <span>100</span>
          </div>
        </div>
        <fieldset>
          <legend className="mb-[9px]">{t('board.sticky.layers')}</legend>
          <div className="gap-2 flex flex-wrap">
            {layerActions.map(({ move: layerMove, Icon }) => (
              <Button
                key={layerMove}
                type="button"
                variant="sticky"
                size="sticky-layer"
                disabled={getLayerDestination(layerMove, layerIndex, lastLayerIndex) === layerIndex}
                aria-label={t('board.sticky.layer.' + layerMove)}
                title={t('board.sticky.layer.' + layerMove)}
                onClick={() => move(layerMove)}
              >
                <Icon size={18} aria-hidden="true" />
              </Button>
            ))}
          </div>
        </fieldset>
      </div>
    </aside>
  )
}
