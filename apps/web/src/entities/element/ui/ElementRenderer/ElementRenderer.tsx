import { ElementEnum, type Element } from '@fanera/contracts'
import { memo } from 'react'
import { ShapeElementRenderer } from '../ShapeElementRenderer/ShapeElementRenderer'

interface ElementRendererProps {
  element: Element
}

export const ElementRenderer = memo(({ element }: ElementRendererProps) => {
  switch (element.type) {
    case ElementEnum.SHAPE:
      return <ShapeElementRenderer element={element} />
    case ElementEnum.STICKY:
    case ElementEnum.TEXT:
    case ElementEnum.IMAGE:
    case ElementEnum.CONNECTOR:
    case ElementEnum.GROUP:
    case ElementEnum.FRAME:
      return null
    default:
      element satisfies never
      return null
  }
})
