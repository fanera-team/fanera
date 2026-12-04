import { useEffect } from 'react'
import { useAuthCooldownStore } from './auth-cooldown-store'

export function useAuthCooldown() {
  const retryAt = useAuthCooldownStore((state) => state.retryAt)

  useEffect(() => {
    if (!retryAt) return

    let timer: ReturnType<typeof setTimeout>
    const scheduleExpiry = () => {
      const delay = Math.min(Math.max(0, retryAt - Date.now()), 2_147_483_647)
      timer = setTimeout(() => {
        if (Date.now() < retryAt) scheduleExpiry()
        else
          useAuthCooldownStore.setState((state) =>
            state.retryAt === retryAt ? { retryAt: 0 } : state,
          )
      }, delay)
    }

    scheduleExpiry()
    return () => clearTimeout(timer)
  }, [retryAt])

  return retryAt > 0
}
