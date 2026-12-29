import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Stage, Layer, Rect } from 'react-konva'
import type { Layer as LayerType } from 'konva/lib/Layer'
import type { Stage as StageType } from 'konva/lib/Stage'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { Vector2d } from 'konva/lib/types'
import { useCanvasStore, type Camera } from '@/entities/canvas'
import {
  ElementEnum,
  ElementRenderer,
  addBoardElement,
  deleteBoardElement,
  STICKY_BACKGROUNDS,
  STICKY_CORNER_RADIUS,
  compareByZ,
  createStickyElement,
  getBoardElements,
  nextZKey,
  updateBoardElement,
  useBoardElementsYjs,
  useElementsStore,
  useOptionalBoardDocument,
  type BoardSticky,
} from '@/entities/element'
import { ANONYMOUS_USER_ID, getCurrentUserId } from '@/shared/api'
import { ConfirmDialog, type BoardTool } from '@/shared/components/ui'
import { getPointerPosition } from '../lib/pointer/pointer'
import { useCanvasInteraction } from '../lib/useCanvasInteraction/useCanvasInteraction'
import { useStickyPlacement } from '../lib/useStickyPlacement'
import { useStickyTransform, type StickyCorner } from '../lib/useStickyTransform'
import { BoardGrid } from './BoardGrid'
import { StickyOverlay } from './StickyOverlay'
import { StickyProperties, StickySwatches } from './StickyProperties'

interface BoardCanvasProps {
  width: number | undefined
  height: number | undefined
  activeTool?: BoardTool
  onToolChange?: (tool: BoardTool) => void
  onClick?: ((screenPoint: Vector2d) => void) | null
}

interface EditSession {
  sticky: BoardSticky
  trigger?: HTMLButtonElement
}

function stickyIdAt(event: KonvaEventObject<MouseEvent>): string | undefined {
  return event.target?.findAncestor('.sticky', true)?.id()
}

function isEditor(target: EventTarget | null) {
  return target instanceof HTMLElement && target.hasAttribute('data-sticky-editor')
}

function isStickyOverlayControl(target: EventTarget | null) {
  return (
    isEditor(target) ||
    (target instanceof Element && target.closest('[data-resize-corner]') !== null)
  )
}

export function BoardCanvas({
  width,
  height,
  activeTool,
  onToolChange,
  onClick,
}: BoardCanvasProps) {
  const { t, i18n } = useTranslation('ui')
  const store = useElementsStore()
  const document = useOptionalBoardDocument()
  const yjsElements = useBoardElementsYjs()
  const layerRef = useRef<LayerType>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const sessionRef = useRef<EditSession | null>(null)
  const consumedPointer = useRef<PointerEvent | null>(null)
  const [stageContent, setStageContent] = useState<HTMLDivElement | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [hoveringSticky, setHoveringSticky] = useState(false)
  const [background, setBackground] = useState<string>(STICKY_BACKGROUNDS.yellow)
  const gridVisible = useCanvasStore((state) => state.gridVisible)
  const readOnly = useStore(store, (state) => state.readOnly)
  const legacyElements = useStore(store, (state) => state.elements)
  const elements = yjsElements ?? legacyElements
  const orderedElements = useMemo(() => [...elements].sort(compareByZ), [elements])
  const selectedIndex =
    selectedId === null ? -1 : orderedElements.findIndex((element) => element.id === selectedId)
  const selected = orderedElements[selectedIndex]
  const transform = useStickyTransform()

  function previewElement<T extends (typeof elements)[number]>(element: T): T {
    return element.id === transform.preview?.id
      ? { ...element, ...transform.preview.bounds }
      : element
  }
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
        day: 'numeric',
        month: 'short',
      }),
    [i18n.resolvedLanguage, i18n.language],
  )

  const updateOverlay = useCallback(({ x, y, scale }: Camera) => {
    if (overlayRef.current) {
      overlayRef.current.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
    }
  }, [])
  const { camera, cursor, handlers } = useCanvasInteraction({
    layerRef,
    onCameraApplied: updateOverlay,
  })

  const getRenderedCamera = useCallback((): Camera => {
    const layer = layerRef.current
    return layer ? { ...layer.position(), scale: layer.scaleX() } : camera
  }, [camera])

  const startTransform = transform.start
  const onResize = useCallback(
    (sticky: BoardSticky, event: PointerEvent, corner: StickyCorner) => {
      if (!readOnly && stageContent) {
        startTransform(event, sticky, corner, stageContent, getRenderedCamera)
      }
    },
    [stageContent, startTransform, getRenderedCamera, readOnly],
  )

  const attachStage = useCallback((stage: StageType | null) => {
    setStageContent(stage?.getContent() ?? null)
  }, [])

  // Pan updates the layer and overlay directly. After a React commit Konva may have
  // applied a zoom or resized the Stage, so read back the actual layer transform.
  useLayoutEffect(() => {
    const layer = layerRef.current
    if (stageContent && layer) updateOverlay({ ...layer.position(), scale: layer.scaleX() })
  }, [camera, stageContent, width, height, updateOverlay])

  const finishEdit = useCallback(
    (save: boolean, restoreFocus = false) => {
      const session = sessionRef.current
      if (!session) return
      sessionRef.current = null
      const editor = editorRef.current
      const previousText = session.sticky.text ?? ''
      if (
        save &&
        !readOnly &&
        editor?.dataset.stickyEditor === session.sticky.id &&
        editor.value !== previousText
      ) {
        if (document) updateBoardElement(document, session.sticky.id, { text: editor.value })
        else store.getState().updateSticky(session.sticky.id, { text: editor.value })
      }
      setEditingId(null)
      if (restoreFocus && session.trigger) {
        // The button is back in tab order after the edit has been closed.
        requestAnimationFrame(() => session.trigger?.focus({ preventScroll: true }))
      }
    },
    [document, readOnly, store],
  )

  useEffect(() => {
    if (readOnly) finishEdit(false)
  }, [finishEdit, readOnly])

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      consumedPointer.current = null
      if (event.button !== 0 || !sessionRef.current || isEditor(event.target)) return
      consumedPointer.current = event
      finishEdit(true)
    }
    function onEscape(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || sessionRef.current) return
      if (event.key === 'Escape') {
        setSelectedId(null)
        return
      }
      if (!readOnly && (event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        const target = event.target
        if (
          target instanceof HTMLElement &&
          (target.isContentEditable || target.matches('input, textarea'))
        )
          return
        event.preventDefault()
        setDeleteTargetId(selectedId)
      }
    }

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onEscape)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onEscape)
    }
  }, [document, finishEdit, readOnly, selectedId, store])

  const startEdit = useCallback(
    (sticky: BoardSticky, trigger?: HTMLButtonElement) => {
      if (readOnly || sessionRef.current?.sticky.id === sticky.id) return
      finishEdit(true)
      sessionRef.current = { sticky, trigger }
      setSelectedId(sticky.id)
      setEditingId(sticky.id)
    },
    [finishEdit, readOnly],
  )

  const { previewRef, cancel, start, move, finish } = useStickyPlacement({
    enabled: activeTool === 'sticky' && !readOnly,
    stageContent,
    getCamera: getRenderedCamera,
    onPlace: (bounds) => {
      if (readOnly) return
      const { elements, addElement } = store.getState()
      const sticky = createStickyElement({
        ...bounds,
        z: nextZKey(document ? getBoardElements(document) : elements),
        createdBy: getCurrentUserId() ?? ANONYMOUS_USER_ID,
        fill: background,
      })
      if (document) addBoardElement(document, sticky)
      else addElement(sticky)
      startEdit(sticky)
      onToolChange?.('select')
    },
  })

  if (!width || !height) return null

  function findSticky(id: string) {
    const element =
      elements.find((candidate) => candidate.id === id) ??
      (document ? getBoardElements(document).find((candidate) => candidate.id === id) : undefined)
    return element?.type === ElementEnum.STICKY ? element : undefined
  }

  function onPointerDown(event: KonvaEventObject<PointerEvent>) {
    if (event.evt.button !== 0) {
      cancel()
      return
    }
    // Konva handles the native event before the resize handle's React handler.
    if (consumedPointer.current === event.evt || isStickyOverlayControl(event.evt.target)) return
    if (readOnly) return
    const id = stickyIdAt(event)
    const sticky = id && findSticky(id)
    if (sticky && stageContent) {
      setSelectedId(sticky.id)
      transform.start(event.evt, sticky, 'move', stageContent, getRenderedCamera)
      return
    }
    start(event)
  }

  function onPointerClick(event: KonvaEventObject<PointerEvent>) {
    if (
      event.evt.button !== 0 ||
      isStickyOverlayControl(event.evt.target) ||
      sessionRef.current ||
      transform.isDragging()
    )
      return
    const id = stickyIdAt(event)
    if (id || activeTool !== 'sticky') setSelectedId(id ?? null)
  }

  function onPointerDoubleClick(event: KonvaEventObject<PointerEvent>) {
    if (
      readOnly ||
      event.evt.button !== 0 ||
      isStickyOverlayControl(event.evt.target) ||
      transform.isDragging()
    )
      return
    const id = stickyIdAt(event)
    if (!id) return
    const sticky = findSticky(id)
    if (sticky) startEdit(sticky)
  }

  function clickHandle(event: KonvaEventObject<MouseEvent>) {
    if (
      readOnly ||
      event.evt.button !== 0 ||
      consumedPointer.current ||
      isStickyOverlayControl(event.evt.target) ||
      stickyIdAt(event)
    )
      return
    const pointer = getPointerPosition(event)
    if (pointer && onClick) onClick(pointer)
  }

  return (
    <div className="board-cursors relative size-full overflow-hidden">
      <Stage
        ref={attachStage}
        width={width}
        height={height}
        className={
          cursor === 'cursor-grabbing'
            ? cursor
            : transform.operation
              ? `board-cursor-${transform.operation}`
              : hoveringSticky && !editingId
                ? 'board-cursor-move'
                : undefined
        }
        style={activeTool ? { touchAction: 'none' } : undefined}
        onClick={clickHandle}
        onPointerDown={onPointerDown}
        onPointerMove={(event) => {
          setHoveringSticky(Boolean(stickyIdAt(event)))
          move(event)
        }}
        onPointerUp={finish}
        onPointerClick={onPointerClick}
        onPointerDblClick={onPointerDoubleClick}
        {...handlers}
        onMouseLeave={(event) => {
          setHoveringSticky(false)
          handlers.onMouseLeave?.(event)
        }}
        onWheel={(event) => {
          cancel()
          handlers.onWheel?.(event)
        }}
      >
        <Layer x={camera.x} y={camera.y} scaleX={camera.scale} scaleY={camera.scale} ref={layerRef}>
          {gridVisible && <BoardGrid />}
          {orderedElements.map((element) => (
            <ElementRenderer
              element={previewElement(element)}
              key={element.id}
              editing={editingId === element.id}
              creationDate={
                element.type === ElementEnum.STICKY && element.createdAt !== undefined
                  ? dateFormatter.format(element.createdAt)
                  : undefined
              }
            />
          ))}
          {activeTool === 'sticky' && (
            <Rect
              ref={previewRef}
              visible={false}
              listening={false}
              fill={background}
              opacity={0.65}
              cornerRadius={STICKY_CORNER_RADIUS}
            />
          )}
        </Layer>
      </Stage>

      {stageContent &&
        createPortal(
          <div className="inset-0 pointer-events-none absolute overflow-hidden">
            <div ref={overlayRef} className="top-0 left-0 absolute origin-top-left">
              {orderedElements.map(
                (element) =>
                  element.type === ElementEnum.STICKY && (
                    <StickyOverlay
                      key={element.id}
                      sticky={previewElement(element)}
                      selected={selectedId === element.id}
                      editor={editingId === element.id ? editorRef : null}
                      onEdit={startEdit}
                      onFinish={finishEdit}
                      onResize={onResize}
                    />
                  ),
              )}
            </div>
          </div>,
          stageContent,
        )}

      {!readOnly && selected?.type === ElementEnum.STICKY ? (
        <StickyProperties
          sticky={selected}
          layerIndex={selectedIndex}
          lastLayerIndex={orderedElements.length - 1}
        />
      ) : (
        !readOnly &&
        activeTool === 'sticky' && (
          <div className="border-border bg-card shadow-sticky-panel bottom-4 left-4 rounded-xl p-3 absolute z-10 border">
            <StickySwatches
              label={t('board.sticky.colorLabel')}
              colors={STICKY_BACKGROUNDS}
              value={background}
              onChange={setBackground}
            />
          </div>
        )
      )}

      <ConfirmDialog
        open={deleteTargetId !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetId(null)
        }}
        title={t('confirmDialog.confirm')}
        onConfirm={() => {
          if (deleteTargetId && !readOnly) {
            if (document) deleteBoardElement(document, deleteTargetId)
            else store.getState().removeElement(deleteTargetId)
            setSelectedId(null)
          }
          setDeleteTargetId(null)
        }}
      />
    </div>
  )
}
