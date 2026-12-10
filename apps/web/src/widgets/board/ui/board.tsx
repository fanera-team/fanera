import { useRef, useState } from 'react'
import { useBoardToolShortcuts } from '@/features/board-controls'
import { BoardCanvas } from '@/features/board-canvas'
import { useCreateShape } from '@/features/create-shape'
import {
  CAMERA_BUTTON_ZOOM_STEP,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_ZOOM_CONFIG,
  cameraController,
  getClampedScale,
  useCanvasStore,
  zoomCameraToMiddle,
} from '@/entities/canvas'
import {
  BoardToolbar,
  BoardZoomControl,
  StickyColorPicker,
  type BoardTool,
  type StickyColor,
} from '@/shared/components/ui'
import { useResizeObserver } from '@/shared/lib/hooks'
import { cn } from '@/shared/lib/utils'

const DISABLED_TOOLS: readonly BoardTool[] = ['arrow', 'select', 'sticky', 'text']

export interface BoardProps {
  className?: string
}

export function Board({ className }: BoardProps) {
  const [activeTool, setActiveTool] = useState<BoardTool>('shape')
  const [color, setColor] = useState<StickyColor>('yellow')

  const canvasContainer = useRef<HTMLDivElement>(null)
  const containerSize = useResizeObserver(canvasContainer)
  const camera = useCanvasStore((state) => state.camera)
  const { handleCanvasClick } = useCreateShape({ activeTool, color })

  useBoardToolShortcuts({
    activeTool,
    onToolChange: setActiveTool,
    disabledTools: DISABLED_TOOLS,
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
          onClick={handleCanvasClick}
        />
      </div>

      <div className="inset-0 p-4 pointer-events-none absolute flex flex-col justify-between">
        <div className="flex justify-center">
          <BoardToolbar
            activeTool={activeTool}
            onToolChange={setActiveTool}
            disabledTools={DISABLED_TOOLS}
            className="pointer-events-auto"
          />
        </div>
        <div className="gap-4 flex flex-wrap items-end justify-between">
          <StickyColorPicker
            selectedColor={color}
            onColorChange={setColor}
            className="pointer-events-auto"
          />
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
  )
}
