import { Circle, Rect } from 'react-konva'
import { SHAPE_TYPE, type ShapeElement } from '../../model/elementTypes'
import { memo } from 'react'

interface ShapeElementRendererProps {
  shapeElement: ShapeElement
}

export const ShapeElementRenderer = memo(({ shapeElement }: ShapeElementRendererProps) => {
  switch (shapeElement.shapeType) {
    case SHAPE_TYPE.RECTANGLE:
      return (
        <Rect
          x={shapeElement.x}
          y={shapeElement.y}
          width={shapeElement.width}
          height={shapeElement.height}
          fill={shapeElement.fill}
          stroke={shapeElement.stroke}
          rotation={shapeElement.rotation}
          listening={false}
        />
      )
    case SHAPE_TYPE.CIRCLE:
      return (
        <Circle
          x={shapeElement.x}
          y={shapeElement.y}
          radius={shapeElement.radius}
          fill={shapeElement.fill}
          stroke={shapeElement.stroke}
          rotation={shapeElement.rotation}
        />
      )
    default:
      shapeElement satisfies never
      return null
  }
})
