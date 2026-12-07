import { ElementEnum, ShapeEnum, type ShapeElement } from '@fanera/contracts'
import { DEFAULT_SHAPE_SIZE, DEFAULT_SHAPE_STYLE } from '../config/elementDefaults'

export interface CreateShapeElementParams {
  x: number
  y: number
  z: string
  createdBy: string
  shape?: ShapeElement['shape']
  w?: number
  h?: number
  fill?: string
  stroke?: string
  rotation?: number
}

export function createShapeElement({
  x,
  y,
  z,
  createdBy,
  shape = ShapeEnum.RECTANGLE,
  w = DEFAULT_SHAPE_SIZE.w,
  h = DEFAULT_SHAPE_SIZE.h,
  fill = DEFAULT_SHAPE_STYLE.fill,
  stroke = DEFAULT_SHAPE_STYLE.stroke,
  rotation = 0,
}: CreateShapeElementParams): ShapeElement {
  const style: ShapeElement['style'] = {}

  if (fill) style.fill = fill
  if (stroke) style.stroke = stroke

  return {
    id: crypto.randomUUID(),
    type: ElementEnum.SHAPE,
    shape,
    x,
    y,
    w,
    h,
    rotation,
    z,
    createdBy,
    updatedAt: Date.now(),
    style,
  }
}
