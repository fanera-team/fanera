import { ShapeElementRenderer } from '../ShapeElementRenderer/ShapeElementRenderer'
import { ELEMENT_TYPE, type Element } from '../../model/elementTypes'
import { memo } from 'react'

interface ElementRendererProps {
  element: Element
}

export const ElementRenderer = memo(({ element }: ElementRendererProps) => {
  switch (element.type) {
    case ELEMENT_TYPE.SHAPE:
      return <ShapeElementRenderer shapeElement={element} />
    default: {
      element.type satisfies never
      return null
    }
  }
})
