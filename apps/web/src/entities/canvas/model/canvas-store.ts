import { create } from 'zustand'

export interface Camera {
  x: number
  y: number
  scale: number
}

interface CanvasState {
  camera: Camera
  target: Camera
  gridVisible: boolean
  setCamera: (camera: Camera) => void
  setTarget: (target: Camera) => void
  setGridVisible: (visible: boolean) => void
}

export const useCanvasStore = create<CanvasState>((set) => ({
  camera: { x: 0, y: 0, scale: 1 },
  target: { x: 0, y: 0, scale: 1 },
  gridVisible: true,

  setCamera: (camera) => set({ camera, target: camera }),
  setTarget: (target) => set({ target }),
  setGridVisible: (gridVisible) => set({ gridVisible }),
}))
