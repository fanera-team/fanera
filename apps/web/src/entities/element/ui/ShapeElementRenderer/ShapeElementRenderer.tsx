import { ShapeEnum, type ShapeElement } from '@fanera/contracts'
import { Ellipse, Rect } from 'react-konva'
import { memo } from 'react'

interface ShapeElementRendererProps {
  element: ShapeElement
}

export const ShapeElementRenderer = memo(({ element }: ShapeElementRendererProps) => {
  const { x, y, w, h, rotation, style } = element

  switch (element.shape) {
    case ShapeEnum.RECTANGLE:
      return (
        <Rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={style.fill}
          stroke={style.stroke}
          strokeWidth={style.strokeWidth}
          rotation={rotation}
          listening={false}
        />
      )
    case ShapeEnum.ELLIPSE:
      return (
        <Ellipse
          x={x + w / 2}
          y={y + h / 2}
          radiusX={w / 2}
          radiusY={h / 2}
          fill={style.fill}
          stroke={style.stroke}
          strokeWidth={style.strokeWidth}
          rotation={rotation}
          listening={false}
        />
      )
    default:
      return null
  }
})
