import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { ElementEnum, ShapeEnum, type ShapeElement } from '@fanera/contracts'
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
  Ellipse: ({ x, y, radiusX, radiusY, fill, stroke }: Record<string, unknown>) => (
    <div
      data-testid="ellipse"
      data-x={String(x)}
      data-y={String(y)}
      data-radius-x={String(radiusX)}
      data-radius-y={String(radiusY)}
      data-fill={String(fill)}
      data-stroke={String(stroke)}
    />
  ),
}))

const rectangle: ShapeElement = {
  id: '11111111-1111-4111-8111-111111111111',
  type: ElementEnum.SHAPE,
  shape: ShapeEnum.RECTANGLE,
  x: 10,
  y: 20,
  w: 100,
  h: 50,
  rotation: 0,
  z: '1',
  createdBy: '11111111-1111-4111-8111-111111111111',
  updatedAt: 0,
  style: { fill: '#ffe99e', stroke: '#333333' },
}

const ellipse: ShapeElement = {
  ...rectangle,
  id: '22222222-2222-4222-8222-222222222222',
  shape: ShapeEnum.ELLIPSE,
  x: 5,
  y: 6,
  w: 30,
  h: 20,
  style: { fill: '#f8dde3' },
}

describe('ElementRenderer', () => {
  test('renders a rectangle with the element geometry', () => {
    render(<ElementRenderer element={rectangle} />)

    const rect = screen.getByTestId('rect')
    expect(rect).toHaveAttribute('data-x', '10')
    expect(rect).toHaveAttribute('data-y', '20')
    expect(rect).toHaveAttribute('data-width', '100')
    expect(rect).toHaveAttribute('data-height', '50')
    expect(rect).toHaveAttribute('data-fill', '#ffe99e')
    expect(rect).toHaveAttribute('data-stroke', '#333333')
  })

  test('renders an ellipse with the centre in the middle of the element box', () => {
    render(<ElementRenderer element={ellipse} />)

    const rendered = screen.getByTestId('ellipse')
    expect(rendered).toHaveAttribute('data-x', '20')
    expect(rendered).toHaveAttribute('data-y', '16')
    expect(rendered).toHaveAttribute('data-radius-x', '15')
    expect(rendered).toHaveAttribute('data-radius-y', '10')
    expect(rendered).toHaveAttribute('data-fill', '#f8dde3')
  })
})
