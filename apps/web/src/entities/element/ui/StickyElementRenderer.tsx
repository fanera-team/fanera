import { Group, Rect, Text } from 'react-konva'
import type { BoardSticky } from '../model/board-element'
import {
  DEFAULT_STICKY_STYLE,
  STICKY_CORNER_RADIUS,
  STICKY_LINE_HEIGHT,
  STICKY_TEXT_COLORS,
  getStickyStyle,
  getStickyTextBox,
} from '../config/sticky'

interface StickyElementRendererProps {
  element: BoardSticky
  editing?: boolean
  creationDate?: string
}

export function StickyElementRenderer({
  element,
  editing,
  creationDate,
}: StickyElementRendererProps) {
  const { id, x, y, w, h, style, text, rotation, opacity = 1, verticalAlign = 'middle' } = element
  const appearance = getStickyStyle(style)
  const { x: textX, y: textY, width, height } = getStickyTextBox(w, h)

  return (
    <Group id={id} name="sticky" x={x} y={y} rotation={rotation}>
      <Rect
        width={w}
        height={h}
        preventDefault={false}
        fill={appearance.fill}
        stroke={style.stroke}
        strokeWidth={style.strokeWidth}
        cornerRadius={STICKY_CORNER_RADIUS}
        opacity={opacity}
        shadowColor="#1d2d26"
        shadowBlur={2}
        shadowOffset={{ x: 4, y: 5 }}
        shadowOpacity={0.18}
      />
      <Group clipWidth={w} clipHeight={h} listening={false} opacity={opacity}>
        {!editing && (
          <Text
            x={textX}
            y={textY}
            width={width}
            height={height}
            text={text}
            fill={appearance.color}
            fontFamily={appearance.fontFamily}
            fontSize={appearance.fontSize}
            fontStyle={String(appearance.fontWeight)}
            lineHeight={STICKY_LINE_HEIGHT}
            align={appearance.textAlign}
            verticalAlign={verticalAlign}
          />
        )}
        {creationDate && w >= 80 && h >= 58 && (
          <Text
            x={12}
            y={h - 32}
            width={w - 28}
            height={18}
            text={creationDate}
            fontFamily={DEFAULT_STICKY_STYLE.fontFamily}
            fontSize={11}
            fontStyle={String(DEFAULT_STICKY_STYLE.fontWeight)}
            fill={STICKY_TEXT_COLORS.ink}
            align="right"
            verticalAlign="middle"
            wrap="none"
          />
        )}
      </Group>
    </Group>
  )
}
