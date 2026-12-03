import { throttle } from '@/shared/lib/throttle'
import { useEffect, useMemo, useState, type RefObject } from 'react'

interface Size {
  width: number | undefined
  height: number | undefined
}

type SizeUpdater = ((size: Size) => void) & { cancel?: () => void }

export function useResizeObserver<T extends HTMLElement>(
  ref: RefObject<T | null>,
  throttleMs: number = 16,
): Size {
  const [size, setSize] = useState<Size>({ height: undefined, width: undefined })

  const updateSize = useMemo<SizeUpdater>(() => {
    if (throttleMs <= 0) {
      return (nextSize: Size) => setSize(nextSize)
    }
    return throttle(setSize, throttleMs)
  }, [throttleMs, setSize])

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      updateSize({ width, height })
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      updateSize.cancel?.()
    }
  }, [ref, updateSize])
  return size
}
