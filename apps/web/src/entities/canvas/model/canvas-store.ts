import { create } from 'zustand'

export interface Camera {
  x: number
  y: number
  scale: number
}

interface CanvasState {
  camera: Camera
  target: Camera
  setCamera: (camera: Camera) => void
  setTarget: (target: Camera) => void
}

export const useCanvasStore = create<CanvasState>((set) => ({
  camera: { x: 0, y: 0, scale: 1 },
  target: { x: 0, y: 0, scale: 1 },

  setCamera: (camera) => set({ camera, target: camera }),
  setTarget: (target) => set({ target }),
}))
