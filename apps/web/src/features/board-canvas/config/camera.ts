import type { ThrottleOptions } from '@/shared/lib/throttle'
export const CAMERA_THROTTLE_MS = 25
export const CAMERA_THROTTLE_OPTIONS = {
  leading: false,
  trailing: true,
} as const satisfies ThrottleOptions
export const PAN_MOUSE_BUTTON = 1 // numerical value of middle mouse button in konva mouse event
