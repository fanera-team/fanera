import { cameraController, screenToWorld } from '@/entities/canvas'
import {
  SHAPE_COLOR_PALETTE,
  addBoardElement,
  createShapeElement,
  getBoardElements,
  nextZKey,
  useElementsStore,
  useOptionalBoardDocument,
} from '@/entities/element'
import { ANONYMOUS_USER_ID, getCurrentUserId } from '@/shared/api'
import type { BoardTool, StickyColor } from '@/shared/components/ui'
import type { Vector2d } from 'konva/lib/types'

interface UseCreateShapeParams {
  activeTool: BoardTool
  color: StickyColor
}

export function useCreateShape({ activeTool, color }: UseCreateShapeParams) {
  const store = useElementsStore()
  const document = useOptionalBoardDocument()
  const { addElement } = store.getState()

  let handleCanvasClick: ((screenPoint: Vector2d) => void) | null = null

  function createShape(screenPoint: Vector2d) {
    const camera = cameraController.getTarget()
    const worldPoint = screenToWorld(camera, screenPoint.x, screenPoint.y)
    const element = createShapeElement({
      x: worldPoint.x,
      y: worldPoint.y,
      z: nextZKey(document ? getBoardElements(document) : store.getState().elements),
      createdBy: getCurrentUserId() ?? ANONYMOUS_USER_ID,
      fill: SHAPE_COLOR_PALETTE[color],
    })
    if (document) addBoardElement(document, element)
    else addElement(element)
  }

  switch (activeTool) {
    case 'shape':
      handleCanvasClick = createShape
  }

  return { handleCanvasClick }
}
