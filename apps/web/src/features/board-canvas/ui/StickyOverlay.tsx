import { memo, useLayoutEffect, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { StickyCorner } from '../lib/useStickyTransform'
import {
  getStickyStyle,
  STICKY_LINE_HEIGHT,
  STICKY_TEXT_LIMIT,
  getStickyTextBox,
  type BoardSticky,
} from '@/entities/element'

interface StickyOverlayProps {
  sticky: BoardSticky
  selected: boolean
  editor: RefObject<HTMLTextAreaElement | null> | null
  onEdit: (sticky: BoardSticky, trigger: HTMLButtonElement) => void
  onFinish: (save: boolean, restoreFocus?: boolean) => void
  onResize?: (sticky: BoardSticky, event: PointerEvent, corner: StickyCorner) => void
}

const resizeCorners = {
  nw: '-top-1 -left-1',
  ne: '-top-1 -right-1',
  sw: '-bottom-1 -left-1',
  se: '-bottom-1 -right-1',
} as const satisfies Record<StickyCorner, string>

function fitEditor(textarea: HTMLTextAreaElement) {
  const scrollTop = textarea.scrollTop
  textarea.style.height = '0px'
  textarea.style.height = textarea.scrollHeight + 'px'
  textarea.scrollTop = scrollTop
}

const verticalPlacement = {
  top: 'justify-start',
  middle: 'justify-center',
  bottom: 'justify-end',
}

export const StickyOverlay = memo(function StickyOverlay({
  sticky,
  selected,
  editor,
  onEdit,
  onFinish,
  onResize,
}: StickyOverlayProps) {
  const { t } = useTranslation('ui')
  const { x, y, w, h, rotation, text, opacity = 1, verticalAlign = 'middle' } = sticky
  const { x: textX, y: textY, width, height } = getStickyTextBox(w, h)
  const style = getStickyStyle(sticky.style)

  useLayoutEffect(() => {
    const textarea = editor?.current
    if (!textarea) return
    fitEditor(textarea)
    textarea.focus({ preventScroll: true })
    textarea.setSelectionRange(textarea.value.length, textarea.value.length)
  }, [editor])

  return (
    <div
      className="top-0 left-0 absolute origin-top-left"
      style={{ width: w, height: h, transform: `translate(${x}px, ${y}px) rotate(${rotation}deg)` }}
    >
      {selected && !editor && (
        <div aria-hidden="true" className="border-ring -inset-1 absolute rounded-[9px] border">
          {(Object.keys(resizeCorners) as StickyCorner[]).map((corner) => (
            <span
              key={corner}
              data-resize-corner={corner}
              className={
                resizeCorners[corner] +
                ' border-ring bg-card size-2 absolute z-10 rounded-[2px] border' +
                (onResize ? ` pointer-events-auto touch-none board-cursor-${corner}` : '')
              }
              onPointerDown={(event) => {
                if (event.button !== 0 || !onResize) return
                event.preventDefault()
                event.stopPropagation()
                onResize(sticky, event.nativeEvent, corner)
              }}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        tabIndex={editor ? -1 : 0}
        className="focus-visible:outline-ring inset-0 rounded-lg absolute cursor-[inherit] focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-label={text ? t('board.sticky.editNamed', { text }) : t('board.sticky.editText')}
        onClick={(event) => onEdit(sticky, event.currentTarget)}
      />
      {editor && (
        <div
          className={'absolute flex flex-col ' + verticalPlacement[verticalAlign]}
          style={{ left: textX, top: textY, width, height }}
        >
          <textarea
            ref={editor}
            data-sticky-editor={sticky.id}
            aria-label={t('board.sticky.editText')}
            defaultValue={text}
            maxLength={STICKY_TEXT_LIMIT}
            rows={1}
            spellCheck={false}
            className="p-0 pointer-events-auto block max-h-full w-full resize-none overflow-auto border-0 bg-transparent wrap-anywhere outline-none"
            style={{
              opacity,
              color: style.color,
              fontFamily: style.fontFamily,
              fontSize: style.fontSize,
              fontWeight: style.fontWeight,
              lineHeight: STICKY_LINE_HEIGHT,
              textAlign: style.textAlign,
            }}
            onInput={(event) => fitEditor(event.currentTarget)}
            onBlur={() => onFinish(true)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
                event.preventDefault()
                event.stopPropagation()
                onFinish(event.key === 'Enter', true)
              }
            }}
          />
        </div>
      )}
    </div>
  )
})
