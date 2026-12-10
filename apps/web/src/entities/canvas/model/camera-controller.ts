import { throttle } from '@/shared/lib/throttle'
import { CAMERA_THROTTLE_MS, CAMERA_THROTTLE_OPTIONS } from '../config/camera'
import { useCanvasStore, type Camera } from './canvas-store'

const scheduleWrite = throttle(
  () => {
    const { target, setCamera } = useCanvasStore.getState()
    setCamera(target)
  },
  CAMERA_THROTTLE_MS,
  CAMERA_THROTTLE_OPTIONS,
)

export const cameraController = {
  getTarget(): Camera {
    return useCanvasStore.getState().target
  },

  setTarget(camera: Camera): void {
    useCanvasStore.getState().setTarget(camera)
  },

  commit(camera: Camera): void {
    scheduleWrite.cancel()
    useCanvasStore.getState().setCamera(camera)
  },

  schedule(camera: Camera): void {
    useCanvasStore.getState().setTarget(camera)
    scheduleWrite()
  },

  cancel(): void {
    scheduleWrite.cancel()
  },
}
