import type { ThrottleOptions } from '@/shared/lib/throttle'

export const CAMERA_ZOOM_CONFIG = {
  min: 0.1,
  max: 5,
  scaleFactor: 1.1,
} as const
export const CAMERA_BUTTON_ZOOM_STEP = 0.25
export const CAMERA_DEFAULT_ZOOM = 1

export const CAMERA_THROTTLE_MS = 25
export const CAMERA_THROTTLE_OPTIONS = {
  leading: false,
  trailing: true,
} as const satisfies ThrottleOptions
