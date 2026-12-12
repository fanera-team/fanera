import { useId, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, BringToFront, SendToBack } from 'lucide-react'
import { cva } from 'class-variance-authority'
import {
  STICKY_BACKGROUNDS,
  getStickyStyle,
  STICKY_FONT_SIZES,
  STICKY_TEXT_COLORS,
  getLayerDestination,
  useElementsStore,
  type BoardSticky,
  type LayerMove,
} from '@/entities/element'

const panel =
  'border-border bg-card text-card-foreground shadow-sticky-panel pointer-events-auto rounded-xl border p-4'
const optionButton = cva(
  'bg-sticky-control text-card-foreground hover:bg-accent focus-visible:outline-ring rounded-[7px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40',
  {
    variants: {
      selected: { true: 'bg-accent text-primary', false: '' },
      size: {
        font: 'h-[34px] w-[47px] text-[13px]',
        alignment: 'h-8 w-16 text-[10px]',
        layer: 'h-[42px] w-[47px] inline-grid place-items-center',
      },
    },
  },
)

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
  const opacityId = useId()
  const updateSticky = useElementsStore((state) => state.updateSticky)
  const moveSticky = useElementsStore((state) => state.moveSticky)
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
          onChange={(color) => updateSticky(sticky.id, { style: { color } })}
        />
        <StickySwatches
          label={t('board.sticky.background')}
          colors={STICKY_BACKGROUNDS}
          value={style.fill}
          onChange={(fill) => updateSticky(sticky.id, { style: { fill } })}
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
              <button
                key={label}
                type="button"
                aria-pressed={style.fontSize === fontSize}
                className={optionButton({ selected: style.fontSize === fontSize, size: 'font' })}
                onClick={() => updateSticky(sticky.id, { style: { fontSize } })}
              >
                {label}
              </button>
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
              <button
                key={textAlign}
                type="button"
                aria-pressed={style.textAlign === textAlign}
                className={optionButton({
                  selected: style.textAlign === textAlign,
                  size: 'alignment',
                })}
                onClick={() => updateSticky(sticky.id, { style: { textAlign } })}
              >
                {t('board.sticky.align.' + textAlign)}
              </button>
            ))}
          </div>
          <div
            role="group"
            aria-label={t('board.sticky.verticalAlign')}
            className="mt-2 gap-2 flex flex-wrap"
          >
            {verticalAlignments.map((verticalAlign) => (
              <button
                key={verticalAlign}
                type="button"
                aria-pressed={(sticky.verticalAlign ?? 'middle') === verticalAlign}
                className={optionButton({
                  selected: (sticky.verticalAlign ?? 'middle') === verticalAlign,
                  size: 'alignment',
                })}
                onClick={() => updateSticky(sticky.id, { verticalAlign })}
              >
                {t('board.sticky.align.' + verticalAlign)}
              </button>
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
            onChange={(event) =>
              updateSticky(sticky.id, { opacity: event.currentTarget.valueAsNumber / 100 })
            }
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
            {layerActions.map(({ move, Icon }) => (
              <button
                key={move}
                type="button"
                disabled={getLayerDestination(move, layerIndex, lastLayerIndex) === layerIndex}
                aria-label={t('board.sticky.layer.' + move)}
                title={t('board.sticky.layer.' + move)}
                className={optionButton({ size: 'layer' })}
                onClick={() => moveSticky(sticky.id, move)}
              >
                <Icon size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </aside>
  )
}
