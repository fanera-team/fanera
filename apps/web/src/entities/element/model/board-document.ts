import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import * as Y from 'yjs'
import type { BoardElement, StickyPatch } from './board-element'
import { COLLAB_ORIGINS } from '../lib/collab/origins'
import { compareByZ, getLayerDestination, nextZKeyFrom, type LayerMove } from '../lib/z-order'

export type BoardDocument = {
  boardId: string
  doc: Y.Doc
  elements: Y.Map<Y.Map<unknown>>
  meta: Y.Map<unknown>
  /** Локальные записи запрещены, если сервер отказал в праве на редактирование. */
  readOnly: boolean
}

export const BoardDocumentContext = createContext<BoardDocument | null>(null)

/** Кэш плоских моделей: одна модель на Y.Map элемента. */
const elementModels = new WeakMap<Y.Map<unknown>, BoardElement>()

/** Создаёт Y.Doc для доски и его коллекции элементов и мета-данных. */
export function createBoardDocument(
  boardId: string,
  options: { readOnly?: boolean } = {},
): BoardDocument {
  const doc = new Y.Doc()
  const elements = doc.getMap<Y.Map<unknown>>('elements')

  // Сбрасываем модель только у элемента, чьё поле или вложенный тип изменились.
  elements.observeDeep((events) => {
    for (const event of events) {
      const [elementId] = event.path
      if (typeof elementId === 'string') {
        const element = elements.get(elementId)
        if (element) elementModels.delete(element)
        continue
      }

      // Удаление или замена элемента в корневой карте не содержит его id в path.
      for (const change of event.keys.values()) {
        if (change.oldValue instanceof Y.Map) elementModels.delete(change.oldValue)
      }
    }
  })

  return {
    boardId,
    doc,
    elements,
    meta: doc.getMap<unknown>('meta'),
    readOnly: options.readOnly ?? false,
  }
}

/** Возвращает документ доски из контекста; выбрасывает ошибку вне провайдера. */
export function useBoardDocument() {
  const document = useContext(BoardDocumentContext)
  if (!document) throw new Error('Board document provider is missing')
  return document
}

/** Возвращает документ доски из контекста или null, если провайдер не установлен. */
export function useOptionalBoardDocument() {
  return useContext(BoardDocumentContext)
}

/** Преобразует Y.Map элемента в плоский объект модели для React. */
function readElement(element: Y.Map<unknown>): BoardElement {
  const cached = elementModels.get(element)
  if (cached) return cached

  const model = element.toJSON() as BoardElement
  elementModels.set(element, model)
  return model
}

/** Возвращает все элементы доски из Y.Doc в виде массива моделей. */
export function getBoardElements(document: BoardDocument): BoardElement[] {
  return Array.from(document.elements.values(), readElement)
}

/** Создаёт Y.Map из плоского объекта и пропускает незаданные поля. */
function createYMap(value: Record<string, unknown>) {
  const map = new Y.Map<unknown>()
  for (const [key, field] of Object.entries(value)) {
    if (field === undefined) continue
    map.set(key, field)
  }
  return map
}

/** Записывает поля модели элемента в Y.Map; текстовые поля сохраняются как Y.Text. */
function writeElementFields(target: Y.Map<unknown>, element: BoardElement) {
  for (const [key, value] of Object.entries(element)) {
    if (value === undefined) continue
    if (key === 'text' && typeof value === 'string') {
      target.set(key, new Y.Text(value))
    } else if (key === 'style' && typeof value === 'object' && value !== null) {
      target.set(key, createYMap(value as Record<string, unknown>))
    } else {
      target.set(key, value)
    }
  }
}

/** Обновляет текст элемента без лишней перезаписи уже совпадающего Y.Text. */
function setElementText(element: Y.Map<unknown>, value: string) {
  const current = element.get('text')
  if (current instanceof Y.Text) {
    const previousValue = current.toString()
    let prefixLength = 0
    while (
      prefixLength < previousValue.length &&
      prefixLength < value.length &&
      previousValue[prefixLength] === value[prefixLength]
    ) {
      prefixLength += 1
    }

    let suffixLength = 0
    while (
      suffixLength < previousValue.length - prefixLength &&
      suffixLength < value.length - prefixLength &&
      previousValue[previousValue.length - suffixLength - 1] ===
        value[value.length - suffixLength - 1]
    ) {
      suffixLength += 1
    }

    const deleteLength = previousValue.length - prefixLength - suffixLength
    const insertValue = value.slice(prefixLength, value.length - suffixLength)
    if (deleteLength > 0) current.delete(prefixLength, deleteLength)
    if (insertValue.length > 0) current.insert(prefixLength, insertValue)
    return
  }

  element.set('text', new Y.Text(value))
}

/** Подписывает React на изменения Y.Map элементов и возвращает актуальный массив. */
export function useBoardElementsYjs() {
  const document = useOptionalBoardDocument()
  const [revision, forceRender] = useState(0)

  useEffect(() => {
    if (!document) return
    const observer = () => forceRender((value) => value + 1)
    document.elements.observe(observer)
    document.elements.observeDeep(observer)
    return () => {
      document.elements.unobserve(observer)
      document.elements.unobserveDeep(observer)
    }
  }, [document])

  return useMemo(() => (document ? getBoardElements(document) : null), [document, revision])
}

/** Добавляет элемент в Y.Doc одной локальной транзакцией с origin local. */
export function addBoardElement(document: BoardDocument, element: BoardElement) {
  if (document.readOnly) return
  document.doc.transact(() => {
    const target = new Y.Map<unknown>()
    document.elements.set(element.id, target)
    writeElementFields(target, element)
  }, COLLAB_ORIGINS.local)
}

/** Удаляет элемент с указанным id одной локальной транзакцией с origin local. */
export function deleteBoardElement(document: BoardDocument, id: string) {
  if (document.readOnly) return
  document.doc.transact(() => document.elements.delete(id), COLLAB_ORIGINS.local)
}

/** Обновляет поля sticky в Y.Doc одной локальной транзакцией с origin local. */
export function updateBoardElement(document: BoardDocument, id: string, patch: StickyPatch) {
  if (document.readOnly) return
  document.doc.transact(() => {
    const element = document.elements.get(id)
    if (!element || element.get('type') !== 'sticky') return

    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue
      if (key === 'text') {
        if (typeof value === 'string') setElementText(element, value)
        continue
      }
      if (key === 'style') {
        const current = element.get('style')
        let style: Y.Map<unknown>
        if (current instanceof Y.Map) {
          style = current as Y.Map<unknown>
        } else {
          style = createYMap(
            typeof current === 'object' && current !== null
              ? (current as Record<string, unknown>)
              : {},
          )
          element.set('style', style)
        }

        for (const [styleKey, styleValue] of Object.entries(value as Record<string, unknown>)) {
          if (styleValue === undefined) continue
          style.set(styleKey, styleValue)
        }
        continue
      }
      element.set(key, value)
    }
    element.set('updatedAt', Date.now())
  }, COLLAB_ORIGINS.local)
}

/** Перемещает sticky по слоям и обновляет затронутые z-ключи одной локальной транзакцией. */
export function moveBoardSticky(document: BoardDocument, id: string, move: LayerMove) {
  if (document.readOnly) return
  document.doc.transact(() => {
    const sorted = Array.from(document.elements.values(), readElement).sort(compareByZ)
    const index = sorted.findIndex((element) => element.id === id && element.type === 'sticky')
    if (index < 0) return
    const destination = getLayerDestination(move, index, sorted.length - 1)
    if (index === destination) return

    const keys = sorted.map((element) => element.z)
    if (new Set(keys).size !== keys.length) {
      let last: string | null = null
      sorted.forEach((_, position) => {
        last = nextZKeyFrom(last)
        keys[position] = last
      })
    }
    const [sticky] = sorted.splice(index, 1)
    sorted.splice(destination, 0, sticky)
    const updatedAt = Date.now()
    sorted.forEach((element, position) => {
      const z = keys[position]
      if (element.z === z) return
      const target = document.elements.get(element.id)
      if (!target) return
      target.set('z', z)
      target.set('updatedAt', updatedAt)
    })
  }, COLLAB_ORIGINS.local)
}
