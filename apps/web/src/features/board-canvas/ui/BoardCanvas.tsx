import { ElementRenderer, useElementsStore } from '@/entities/element'
import { useCanvasInteraction } from '../lib/useCanvasInteraction/useCanvasInteraction'
import { Stage, Layer } from 'react-konva'
import { useRef } from 'react'
import type { Layer as LayerType } from 'konva/lib/Layer'
import type { Vector2d } from 'konva/lib/types'
import { getPointerPosition } from '../lib/pointer/pointer'
import type { KonvaEventObject } from 'konva/lib/Node'

interface BoardCanvasProps {
  width: number | undefined
  height: number | undefined
  onClick: ((screenPoint: Vector2d) => void) | null
}

export function BoardCanvas({ width, height, onClick }: BoardCanvasProps) {
  const layerRef = useRef<LayerType | null>(null)
  const { camera, cursor, handlers } = useCanvasInteraction({ layerRef })
  const elements = useElementsStore((state) => state.elements)

  if (!width || !height) return

  function clickHandle(e: KonvaEventObject<MouseEvent>) {
    const isLeftButton = e.evt.button === 0
    const pointer = getPointerPosition(e)
    if (!pointer || !onClick || !isLeftButton) return
    onClick(pointer)
  }

  return (
    <Stage width={width} height={height} className={cursor} onClick={clickHandle} {...handlers}>
      <Layer x={camera.x} y={camera.y} scaleX={camera.scale} scaleY={camera.scale} ref={layerRef}>
        {elements.map((element) => (
          <ElementRenderer element={element} key={element.id} />
        ))}
      </Layer>
    </Stage>
  )
}
