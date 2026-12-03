import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import {
  ELEMENT_TYPE,
  SHAPE_TYPE,
  type Element,
  type ElementType,
  type ShapeType,
} from '../../model/elementTypes'
import { ElementRenderer } from './ElementRenderer'

vi.mock('react-konva', () => ({
  Rect: ({ x, y, width, height, fill, stroke }: Record<string, unknown>) => (
    <div
      data-testid="rect"
      data-x={String(x)}
      data-y={String(y)}
      data-width={String(width)}
      data-height={String(height)}
      data-fill={String(fill)}
      data-stroke={String(stroke)}
    />
  ),
  Circle: ({ x, y, radius, fill, stroke }: Record<string, unknown>) => (
    <div
      data-testid="circle"
      data-x={String(x)}
      data-y={String(y)}
      data-radius={String(radius)}
      data-fill={String(fill)}
      data-stroke={String(stroke)}
    />
  ),
}))

const shapeFixtures: Record<ShapeType, Element> = {
  [SHAPE_TYPE.RECTANGLE]: {
    id: 'shape-1',
    type: ELEMENT_TYPE.SHAPE,
    shapeType: SHAPE_TYPE.RECTANGLE,
    x: 10,
    y: 20,
    width: 100,
    height: 50,
    fill: '#ffe99e',
    stroke: '#333333',
  },
  [SHAPE_TYPE.CIRCLE]: {
    id: 'circle-1',
    type: ELEMENT_TYPE.SHAPE,
    shapeType: SHAPE_TYPE.CIRCLE,
    x: 5,
    y: 6,
    radius: 15,
    fill: '#f8dde3',
  },
}

const elementFixtures: Record<ElementType, Element> = {
  [ELEMENT_TYPE.SHAPE]: shapeFixtures[SHAPE_TYPE.RECTANGLE],
}

describe('ElementRenderer', () => {
  test('renders a rectangle with the element geometry', () => {
    render(<ElementRenderer element={shapeFixtures[SHAPE_TYPE.RECTANGLE]} />)

    const rect = screen.getByTestId('rect')
    expect(rect).toHaveAttribute('data-x', '10')
    expect(rect).toHaveAttribute('data-y', '20')
    expect(rect).toHaveAttribute('data-width', '100')
    expect(rect).toHaveAttribute('data-height', '50')
    expect(rect).toHaveAttribute('data-fill', '#ffe99e')
    expect(rect).toHaveAttribute('data-stroke', '#333333')
  })

  test('renders a circle for a circle shape', () => {
    render(<ElementRenderer element={shapeFixtures[SHAPE_TYPE.CIRCLE]} />)

    const rendered = screen.getByTestId('circle')
    expect(rendered).toHaveAttribute('data-x', '5')
    expect(rendered).toHaveAttribute('data-y', '6')
    expect(rendered).toHaveAttribute('data-radius', '15')
    expect(rendered).toHaveAttribute('data-fill', '#f8dde3')
  })

  test.each(Object.values(ELEMENT_TYPE))('renders an element of type %s', (type) => {
    const { container } = render(<ElementRenderer element={elementFixtures[type]} />)

    expect(container).not.toBeEmptyDOMElement()
  })
})
