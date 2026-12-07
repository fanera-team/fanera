import { ElementRenderer, useElementsStore } from '@/entities/element'
import { useCanvasInteraction } from '../lib/useCanvasInteraction/useCanvasInteraction'
import { Stage, Layer } from 'react-konva'
import { useMemo, useRef } from 'react'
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
  // Порядок элементов задаёт z в документе, а Konva рисует детей в том порядке, в котором
  // они переданы, поэтому сортировка по z — это и есть порядок отрисовки.
  const orderedElements = useMemo(
    () =>
      [...elements].sort((first, second) => (first.z < second.z ? -1 : first.z > second.z ? 1 : 0)),
    [elements],
  )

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
        {orderedElements.map((element) => (
          <ElementRenderer element={element} key={element.id} />
        ))}
      </Layer>
    </Stage>
  )
}
