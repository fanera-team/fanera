export const ELEMENT_TYPE = {
  SHAPE: 'shape',
} as const

export type ElementType = (typeof ELEMENT_TYPE)[keyof typeof ELEMENT_TYPE]

export const SHAPE_TYPE = {
  RECTANGLE: 'rectangle',
  CIRCLE: 'circle',
} as const

export type ShapeType = (typeof SHAPE_TYPE)[keyof typeof SHAPE_TYPE]

export interface BaseElement {
  id: string
  type: ElementType
  x: number
  y: number
  rotation?: number
}

export interface BaseShape {
  fill?: string
  stroke?: string
}

export interface RectangleShape extends BaseShape {
  shapeType: typeof SHAPE_TYPE.RECTANGLE
  width: number
  height: number
}

export interface CircleShape extends BaseShape {
  shapeType: typeof SHAPE_TYPE.CIRCLE
  radius: number
}

export type Shape = RectangleShape | CircleShape

export type RectangleElement = BaseElement & RectangleShape

export type CircleElement = BaseElement & CircleShape

export type ShapeElement = RectangleElement | CircleElement

export type Element = ShapeElement
