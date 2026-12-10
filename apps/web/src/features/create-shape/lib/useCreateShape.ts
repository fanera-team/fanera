import { cameraController, screenToWorld } from '@/entities/canvas'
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
  const addElement = useElementsStore((state) => state.addElement)

  let handleCanvasClick: ((screenPoint: Vector2d) => void) | null = null

  function createShape(screenPoint: Vector2d) {
    const camera = cameraController.getTarget()
    const worldPoint = screenToWorld(camera, screenPoint.x, screenPoint.y)
    addElement(
      createShapeElement({
        x: worldPoint.x,
        y: worldPoint.y,
        z: nextZKey(useElementsStore.getState().elements),
        // ВРЕМЕННО: элементы живут в Zustand-сторе, а по frontend.md §1 содержимое доски
        // должно лежать в Y.Doc. Запись переедет вместе с интеграцией Yjs (T2-14).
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
