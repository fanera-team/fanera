import { act, render, waitFor } from '@testing-library/react'
import { useResizeObserver } from './use-resize-observer'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const observers = new Map<Element, ResizeObserverCallback>()
const disconnectCalls: Element[] = []

let mockResizeObserver: typeof ResizeObserver

beforeEach(() => {
  observers.clear()

  mockResizeObserver = class {
    private callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback
    }

    observe(element: Element) {
      observers.set(element, this.callback)
    }

    unobserve(element: Element) {
      observers.delete(element)
    }

    disconnect() {
      const element = [...observers.entries()].find(([, cb]) => cb === this.callback)?.[0]
      if (element) {
        disconnectCalls.push(element)
        observers.delete(element)
      }
    }
  } as unknown as typeof ResizeObserver

  vi.stubGlobal('ResizeObserver', mockResizeObserver)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function triggerResize(element: Element, rect: { width: number; height: number }) {
  const callback = observers.get(element)
  if (!callback) throw new Error('Element is not observed')
  callback([{ contentRect: rect } as ResizeObserverEntry], {} as ResizeObserver)
}

function TestComponent({ throttleMs }: { throttleMs: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const size = useResizeObserver(ref, throttleMs)

  return <div ref={ref} data-testid="resizable" data-width={size.width} data-height={size.height} />
}

function TestComponentWithEmptyRef({ throttleMs }: { throttleMs: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const size = useResizeObserver(ref, throttleMs)

  return <div data-testid="empty">{size.width ?? 'empty'}</div>
}

test('update size when ResizeObserver fires', async () => {
  const { container } = render(<TestComponent throttleMs={0} />)
  const element = container.firstChild as HTMLElement

  expect(element).not.toHaveAttribute('data-width')

  triggerResize(element, { width: 100, height: 100 })

  await waitFor(() => {
    expect(element).toHaveAttribute('data-width', '100')
    expect(element).toHaveAttribute('data-height', '100')
  })
})

test('update size with throttle', async () => {
  vi.useFakeTimers()
  const { container } = render(<TestComponent throttleMs={100} />)
  const element = container.firstChild as HTMLElement

  expect(element).not.toHaveAttribute('data-width')

  act(() => triggerResize(element, { width: 100, height: 100 }))

  expect(element).toHaveAttribute('data-width', '100')
  expect(element).toHaveAttribute('data-height', '100')

  act(() => triggerResize(element, { width: 200, height: 200 }))

  expect(element).toHaveAttribute('data-width', '100')
  expect(element).toHaveAttribute('data-height', '100')

  await act(async () => {
    await vi.advanceTimersByTimeAsync(100)
  })

  expect(element).toHaveAttribute('data-width', '200')
  expect(element).toHaveAttribute('data-height', '200')
})

test('disconnects observer on unmount', async () => {
  const { unmount, container } = render(<TestComponent throttleMs={0} />)
  const element = container.firstChild as HTMLElement

  triggerResize(element, { width: 100, height: 100 })
  await waitFor(() => expect(element).toHaveAttribute('data-width', '100'))

  unmount()

  expect(disconnectCalls).toContain(element)
})

test('doesnt observe when no ref', async () => {
  const { container } = render(<TestComponentWithEmptyRef throttleMs={0} />)
  const element = container.firstChild as HTMLElement

  expect(element).toHaveTextContent('empty')
  expect(observers.size).toBe(0)
})
