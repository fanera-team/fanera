import { cameraController, screenToWorld } from '@/entities/canvas'
import {
  SHAPE_COLOR_PALETTE,
  createShapeElement,
  nextZKey,
  useElementsStore,
} from '@/entities/element'
import { useCurrentUser } from '@/entities/user'
import type { BoardTool, StickyColor } from '@/shared/components/ui'
import type { Vector2d } from 'konva/lib/types'

interface UseCreateShapeParams {
  activeTool: BoardTool
  color: StickyColor
}

export function useCreateShape({ activeTool, color }: UseCreateShapeParams) {
  const store = useElementsStore()
  const { data: user } = useCurrentUser()

  const { addElement } = store.getState()

  let handleCanvasClick: ((screenPoint: Vector2d) => void) | null = null

  function createShape(screenPoint: Vector2d) {
    const camera = cameraController.getTarget()
    const worldPoint = screenToWorld(camera, screenPoint.x, screenPoint.y)

    if (user) {
      addElement(
        createShapeElement({
          x: worldPoint.x,
          y: worldPoint.y,
          z: nextZKey(store.getState().elements),
          // ВРЕМЕННО: элементы живут в Zustand-сторе, а по frontend.md §1 содержимое доски
          // должно лежать в Y.Doc. Запись переедет вместе с интеграцией Yjs (T2-14).
          createdBy: user.id,
          fill: SHAPE_COLOR_PALETTE[color],
        }),
      )
    }
  }

  switch (activeTool) {
    case 'shape':
      handleCanvasClick = createShape
  }

  return { handleCanvasClick }
}
