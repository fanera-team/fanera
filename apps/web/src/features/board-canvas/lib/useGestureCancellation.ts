import { useCallback, useEffect, type RefObject } from 'react'

export function useGestureCancellation(
  gestureRef: RefObject<{ pointerId: number } | null>,
  cancel: () => void,
  enabled = true,
) {
  const cancelPointer = useCallback(
    (event: PointerEvent) => {
      if (event.pointerId === gestureRef.current?.pointerId) cancel()
    },
    [gestureRef, cancel],
  )

  useEffect(() => {
    if (!enabled) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointercancel', cancelPointer)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointercancel', cancelPointer)
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [enabled, cancel, cancelPointer])

  return cancelPointer
}
