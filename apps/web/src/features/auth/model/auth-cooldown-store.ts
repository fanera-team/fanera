import { create } from 'zustand'

export const useAuthCooldownStore = create<{ retryAt: number }>()(() => ({
  retryAt: 0,
}))
