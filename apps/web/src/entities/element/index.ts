export { ElementEnum, ShapeEnum } from '@fanera/contracts'
export type { Element, ShapeElement } from '@fanera/contracts'
export { SHAPE_COLOR_PALETTE } from './config/elementDefaults'
export {
  STICKY_BACKGROUNDS,
  STICKY_CORNER_RADIUS,
  STICKY_DEFAULT_SIZE,
  STICKY_MIN_SIZE,
  STICKY_FONT_SIZES,
  STICKY_LINE_HEIGHT,
  STICKY_TEXT_COLORS,
  STICKY_TEXT_LIMIT,
  getStickyStyle,
  getStickyTextBox,
} from './config/sticky'
export { createShapeBatch, createShapeElement, createStickyElement } from './lib/factories'
export type { CreateShapeBatchParams, CreateShapeElementParams } from './lib/factories'
export { generateKeyBetween, getMaxZ, nextKey, nextZKey, nextZKeyFrom } from './lib/z-order'
export { compareByZ, getLayerDestination } from './lib/z-order'
export type { LayerMove } from './lib/z-order'
export type { BoardSticky, StickyPatch, StickyVerticalAlign } from './model/board-element'
export { BoardSession, BoardElements } from './model/BoardElements'
export {
  BoardDocumentContext,
  addBoardElement,
  createBoardDocument,
  deleteBoardElement,
  getBoardElements,
  moveBoardSticky,
  updateBoardElement,
  useBoardElementsYjs,
  useOptionalBoardDocument,
} from './model/board-document'
export { ElementRenderer } from './ui/ElementRenderer/ElementRenderer'
export {
  createElementsStore,
  useElementsStore,
  useOptionalElementsStore,
  ElementsContext,
} from './model/elementsStore'
