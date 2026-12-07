import { screenToWorld, useCanvasStore } from '@/entities/canvas'
import {
  STICKY_COLOR_PALETTE,
  createShapeElement,
  nextZKey,
  useElementsStore,
} from '@/entities/element'
import { ANONYMOUS_USER_ID, getCurrentUserId } from '@/shared/api'
import type { BoardTool, StickyColor } from '@/shared/components/ui'
import type { Vector2d } from 'konva/lib/types'

interface UseCreateShapeParams {
  activeTool: BoardTool
  color: StickyColor
}

export function useCreateShape({ activeTool, color }: UseCreateShapeParams) {
  const camera = useCanvasStore((state) => state.camera)
  const addElement = useElementsStore((state) => state.addElement)

  let handleCanvasClick: ((screenPoint: Vector2d) => void) | null = null

  function createShape(screenPoint: Vector2d) {
    const worldPoint = screenToWorld(camera, screenPoint.x, screenPoint.y)
    addElement(
      createShapeElement({
        x: worldPoint.x,
        y: worldPoint.y,
        z: nextZKey(useElementsStore.getState().elements),
        createdBy: getCurrentUserId() ?? ANONYMOUS_USER_ID,
        fill: STICKY_COLOR_PALETTE[color],
      }),
    )
  }

  switch (activeTool) {
    case 'shape':
      handleCanvasClick = createShape
  }

  return { handleCanvasClick }
}
