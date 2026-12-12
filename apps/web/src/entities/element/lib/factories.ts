import { ElementEnum, ShapeEnum, type ShapeElement } from '@fanera/contracts'
import {
  DEFAULT_SHAPE_SIZE,
  DEFAULT_SHAPE_STYLE,
  STICKY_COLOR_PALETTE,
} from '../config/elementDefaults'
import { nextZKeyFrom } from './z-order'
import { DEFAULT_STICKY_STYLE } from '../config/sticky'
import type { BoardSticky } from '../model/board-element'

export function createStickyElement({
  x,
  y,
  w,
  h,
  z,
  createdBy,
  fill = DEFAULT_STICKY_STYLE.fill,
}: Pick<BoardSticky, 'x' | 'y' | 'w' | 'h' | 'z' | 'createdBy'> & {
  fill?: string
}): BoardSticky {
  const createdAt = Date.now()
  return {
    id: crypto.randomUUID(),
    type: ElementEnum.STICKY,
    x,
    y,
    w,
    h,
    z,
    createdBy,
    createdAt,
    updatedAt: createdAt,
    rotation: 0,
    opacity: 1,
    verticalAlign: 'middle',
    style: { ...DEFAULT_STICKY_STYLE, fill },
  }
}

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

export interface CreateShapeBatchParams {
  count: number
  createdBy: string
  startZ?: string | null
  columns?: number
  spacing?: number
}

export function createShapeBatch({
  count,
  createdBy,
  startZ = null,
  columns = 100,
  spacing = 30,
}: CreateShapeBatchParams): ShapeElement[] {
  const palette = Object.values(STICKY_COLOR_PALETTE)
  const created: ShapeElement[] = []
  let z = startZ

  for (let index = 0; index < count; index += 1) {
    const key = nextZKeyFrom(z)
    z = key

    created.push(
      createShapeElement({
        x: (index % columns) * spacing,
        y: Math.floor(index / columns) * spacing,
        z: key,
        createdBy,
        fill: palette[index % palette.length],
      }),
    )
  }

  return created
}
