import { ElementEnum } from '@fanera/contracts'
import type { BoardElement } from '../../model/board-element'
import { StickyElementRenderer } from '../StickyElementRenderer'
import { memo } from 'react'
import { ShapeElementRenderer } from '../ShapeElementRenderer/ShapeElementRenderer'

interface ElementRendererProps {
  element: BoardElement
  editing?: boolean
  creationDate?: string
}

export const ElementRenderer = memo(({ element, editing, creationDate }: ElementRendererProps) => {
  switch (element.type) {
    case ElementEnum.SHAPE:
      return <ShapeElementRenderer element={element} />
    case ElementEnum.STICKY:
      return (
        <StickyElementRenderer element={element} editing={editing} creationDate={creationDate} />
      )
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
