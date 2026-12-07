import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBoardToolShortcuts } from '@/features/board-controls'
import {
  BoardToolbar,
  BoardZoomControl,
  Button,
  Checkbox,
  Input,
  StickyColorPicker,
  Switch,
  Tabs,
  type BoardTool,
  type StickyColor,
} from '@/shared/components/ui'
import {
  CAMERA_BUTTON_ZOOM_STEP,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_ZOOM_CONFIG,
  getClampedScale,
  useCanvasStore,
  zoomCameraToMiddle,
} from '@/entities/canvas'
import { BoardCanvas } from '@/features/board-canvas'
import { useResizeObserver } from '@/shared/lib/hooks'
import { useCreateShape } from '@/features/create-shape'
import {
  STICKY_COLOR_PALETTE,
  createShapeElement,
  getMaxZ,
  nextZKeyFrom,
  useElementsStore,
  type Element,
} from '@/entities/element'
import { ANONYMOUS_USER_ID } from '@/shared/api'

type PreviewTab = 'board' | 'components'

export function UiPlayground() {
  const { t } = useTranslation('ui')
  const [tab, setTab] = useState<PreviewTab>('board')
  const [activeTool, setActiveTool] = useState<BoardTool>('shape')
  const [color, setColor] = useState<StickyColor>('yellow')
  const [checked, setChecked] = useState(false)
  const [switched, setSwitched] = useState(false)

  const canvasContainer = useRef<HTMLDivElement>(null)
  const containerSize = useResizeObserver(canvasContainer)
  const { camera, setCamera } = useCanvasStore()
  const addElements = useElementsStore((state) => state.addElements)

  const { handleCanvasClick } = useCreateShape({ activeTool, color })

  function zoomInHandle() {
    if (containerSize.height && containerSize.width) {
      setCamera(
        zoomCameraToMiddle(
          camera,
          { width: containerSize.width, height: containerSize.height },
          getClampedScale(camera.scale + CAMERA_BUTTON_ZOOM_STEP),
        ),
      )
    }
  }
  function zoomOutHandle() {
    if (containerSize.height && containerSize.width) {
      setCamera(
        zoomCameraToMiddle(
          camera,
          { width: containerSize.width, height: containerSize.height },
          getClampedScale(camera.scale - CAMERA_BUTTON_ZOOM_STEP),
        ),
      )
    }
  }
  function fitAllHandle() {
    if (containerSize.height && containerSize.width) {
      setCamera(
        zoomCameraToMiddle(
          camera,
          { width: containerSize.width, height: containerSize.height },
          getClampedScale(CAMERA_DEFAULT_ZOOM),
        ),
      )
    }
  }
  function create5000Elements() {
    const palette = Object.values(STICKY_COLOR_PALETTE)
    const created: Element[] = []
    let z = getMaxZ(useElementsStore.getState().elements)

    for (let index = 0; index < 5000; index += 1) {
      const key = nextZKeyFrom(z)
      z = key
      created.push(
        createShapeElement({
          x: (index % 100) * 30,
          y: Math.floor(index / 100) * 30,
          z: key,
          createdBy: ANONYMOUS_USER_ID,
          fill: palette[index % palette.length],
        }),
      )
    }

    addElements(created)
  }

  useBoardToolShortcuts({
    activeTool,
    onToolChange: setActiveTool,
    enabled: tab === 'board',
  })

  const boardPreview = (
    <section className="mt-6 gap-4 flex flex-col">
      <p className="text-muted-foreground text-sm">{t('showcase.boardHint')}</p>
      <div className="border-border bg-canvas min-w-0 rounded-lg relative min-h-[440px] overflow-hidden border">
        <div ref={canvasContainer} className="inset-0 absolute">
          <BoardCanvas
            width={containerSize.width}
            height={containerSize.height}
            onClick={handleCanvasClick}
          />
        </div>
        <div className="inset-0 p-4 pointer-events-none absolute flex flex-col justify-between">
          <div className="flex justify-center">
            <BoardToolbar
              activeTool={activeTool}
              onToolChange={setActiveTool}
              className="pointer-events-auto"
              disabledTools={['arrow', 'select', 'sticky', 'text']}
            />
            <Button onClick={create5000Elements} className="pointer-events-auto">
              {t('showcase.create5000')}
            </Button>
          </div>
          <div className="gap-4 flex flex-wrap items-end justify-between">
            <StickyColorPicker
              selectedColor={color}
              onColorChange={setColor}
              className="pointer-events-auto"
            />
            <BoardZoomControl
              zoomPercent={Math.round(camera.scale * 100)}
              onZoomIn={zoomInHandle}
              onZoomOut={zoomOutHandle}
              onFitAll={fitAllHandle}
              canZoomIn={camera.scale < CAMERA_ZOOM_CONFIG.max}
              canZoomOut={camera.scale > CAMERA_ZOOM_CONFIG.min}
              className="pointer-events-auto"
            />
          </div>
        </div>
      </div>
    </section>
  )

  const componentsPreview = (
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

  return (
    <div className="max-w-6xl gap-4 p-4 md:p-6 mx-auto flex w-full flex-col">
      <h1 className="text-foreground text-2xl font-semibold">{t('showcase.title')}</h1>
      <Tabs
        value={tab}
        onValueChange={setTab}
        label={t('showcase.tabsLabel')}
        options={[
          { value: 'board', label: t('showcase.boardTab'), content: boardPreview },
          { value: 'components', label: t('showcase.componentsTab'), content: componentsPreview },
        ]}
      />
    </div>
  )
}
