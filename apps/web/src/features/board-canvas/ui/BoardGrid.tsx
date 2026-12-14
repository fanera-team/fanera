import { useLayoutEffect, useRef } from 'react'
import { Shape } from 'react-konva'
import type { Context } from 'konva/lib/Context'
import type { Shape as KonvaShape } from 'konva/lib/Shape'
import { screenToWorld } from '@/entities/canvas'
import { useThemeStore } from '@/shared/lib/theme-store'

const GRID_STEP = 40

function drawGrid(context: Context, shape: KonvaShape) {
  const layer = shape.getLayer()
  const stage = shape.getStage()
  if (!layer || !stage) return

  // При перетаскивании слой уже перемещён, а camera в Zustand ещё хранит старые координаты.
  const camera = { ...layer.position(), scale: layer.scaleX() }
  const topLeft = screenToWorld(camera, 0, 0)
  const bottomRight = screenToWorld(camera, stage.width(), stage.height())

  context.beginPath()
  for (let x = Math.ceil(topLeft.x / GRID_STEP) * GRID_STEP; x <= bottomRight.x; x += GRID_STEP) {
    context.moveTo(x, topLeft.y)
    context.lineTo(x, bottomRight.y)
  }
  for (let y = Math.ceil(topLeft.y / GRID_STEP) * GRID_STEP; y <= bottomRight.y; y += GRID_STEP) {
    context.moveTo(topLeft.x, y)
    context.lineTo(bottomRight.x, y)
  }
  context.strokeShape(shape)
}

export function BoardGrid() {
  const gridRef = useRef<KonvaShape>(null)
  const theme = useThemeStore((state) => state.theme)

  useLayoutEffect(() => {
    const grid = gridRef.current
    const container = grid?.getStage()?.container()
    if (!grid || !container) return

    grid.stroke(getComputedStyle(container).getPropertyValue('--border').trim())
  }, [theme])

  return (
    <Shape
      ref={gridRef}
      sceneFunc={drawGrid}
      strokeWidth={1}
      strokeScaleEnabled={false}
      listening={false}
    />
  )
}
