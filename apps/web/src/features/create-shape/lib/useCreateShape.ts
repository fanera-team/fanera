import { screenToWorld, useCanvasStore } from '@/entities/canvas'
import { createRectangleElement, useElementsStore } from '@/entities/element'
import { COLOR_ACCORDANCE } from '../config/colorAccordance'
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
      createRectangleElement({ x: worldPoint.x, y: worldPoint.y, fill: COLOR_ACCORDANCE[color] }),
    )
  }

  switch (activeTool) {
    case 'shape':
      handleCanvasClick = createShape
  }

  return { handleCanvasClick }
}
