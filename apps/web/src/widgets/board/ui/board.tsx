import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { useBoardToolShortcuts } from '@/features/board-controls'
import { BoardCanvas } from '@/features/board-canvas'
import {
  CAMERA_BUTTON_ZOOM_STEP,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_ZOOM_CONFIG,
  cameraController,
  getClampedScale,
  useCanvasStore,
  zoomCameraToMiddle,
} from '@/entities/canvas'
import { useElementsStore } from '@/entities/element'
import {
  BoardToolbar,
  BoardZoomControl,
  Label,
  Switch,
  type BoardTool,
} from '@/shared/components/ui'
import { useResizeObserver } from '@/shared/lib/hooks'
import { cn } from '@/shared/lib/utils'

const DISABLED_TOOLS: readonly BoardTool[] = ['arrow', 'text', 'shape']
const READ_ONLY_DISABLED_TOOLS: readonly BoardTool[] = ['sticky', 'arrow', 'text', 'shape']

export interface BoardProps {
  className?: string
}

export function Board({ className }: BoardProps) {
  const { t } = useTranslation('ui')
  const gridSwitchId = useId()
  const [activeTool, setActiveTool] = useState<BoardTool>('select')

  const canvasContainer = useRef<HTMLDivElement>(null)
  const containerSize = useResizeObserver(canvasContainer)
  const store = useElementsStore()
  const readOnly = useStore(store, (state) => state.readOnly)
  const disabledTools = readOnly ? READ_ONLY_DISABLED_TOOLS : DISABLED_TOOLS
  const currentTool = readOnly ? 'select' : activeTool
  const camera = useCanvasStore((state) => state.camera)
  const gridVisible = useCanvasStore((state) => state.gridVisible)
  const setGridVisible = useCanvasStore((state) => state.setGridVisible)

  useBoardToolShortcuts({
    activeTool: currentTool,
    onToolChange: setActiveTool,
    disabledTools,
  })

  function zoomBy(step: number) {
    zoomTo(cameraController.getTarget().scale + step)
  }

  function zoomTo(scale: number) {
    if (!containerSize.width || !containerSize.height) return

    cameraController.commit(
      zoomCameraToMiddle(
        cameraController.getTarget(),
        { width: containerSize.width, height: containerSize.height },
        getClampedScale(scale),
      ),
    )
  }

  return (
    <div className={cn('bg-canvas relative overflow-hidden', className)}>
      <div ref={canvasContainer} className="inset-0 absolute">
        <BoardCanvas
          width={containerSize.width}
          height={containerSize.height}
          activeTool={activeTool}
          onToolChange={setActiveTool}
        />
      </div>

      <div className="inset-0 p-4 pointer-events-none absolute flex flex-col justify-between">
        <div className="flex justify-center">
          <BoardToolbar
            activeTool={currentTool}
            onToolChange={setActiveTool}
            disabledTools={disabledTools}
            className="pointer-events-auto"
          />
        </div>
        <div className="gap-4 flex flex-wrap items-end">
          <div className="gap-2 ml-auto flex flex-wrap items-end">
            <Label
              htmlFor={gridSwitchId}
              className="border-border bg-card gap-2 px-3 pointer-events-auto h-[58px] rounded-[10px] border"
            >
              <Switch id={gridSwitchId} checked={gridVisible} onCheckedChange={setGridVisible} />
              {t('board.showGrid')}
            </Label>
            <BoardZoomControl
              zoomPercent={Math.round(camera.scale * 100)}
              onZoomIn={() => zoomBy(CAMERA_BUTTON_ZOOM_STEP)}
              onZoomOut={() => zoomBy(-CAMERA_BUTTON_ZOOM_STEP)}
              onResetScale={() => zoomTo(CAMERA_DEFAULT_ZOOM)}
              canZoomIn={camera.scale < CAMERA_ZOOM_CONFIG.max}
              canZoomOut={camera.scale > CAMERA_ZOOM_CONFIG.min}
              className="pointer-events-auto"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
