import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { useAuthQuery, useLogoutMutation } from '@/features/auth'
import { Header } from '@/widgets/header'
import { Sidebar } from '@/widgets/sidebar'

export function AuthenticatedLayout() {
  const { t } = useTranslation('ui')
  const { data: user } = useAuthQuery()
  const logout = useLogoutMutation()
  const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  const [sidebarOpen, setSidebarOpen] = useState(desktop)
  const [sidebarPinned, setSidebarPinned] = useState(desktop)
  const sidebarOverlay = sidebarOpen && !sidebarPinned

  if (!user) return null

  return (
    <div className="bg-background text-foreground relative flex min-h-screen">
      {sidebarOverlay && (
        <button
          type="button"
          aria-label={t('navigation.closeSidebar')}
          className="bg-foreground/20 inset-0 fixed z-10"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <Sidebar
        open={sidebarOpen}
        pinned={sidebarPinned}
        onClose={() => setSidebarOpen(false)}
        onPinnedChange={setSidebarPinned}
        className={sidebarOverlay ? 'inset-y-0 left-0 fixed z-20' : 'top-0 sticky'}
      />
      <div className="min-w-0 flex min-h-screen flex-1 flex-col">
        <Header
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          user={user}
          onSignOut={logout.isPending ? undefined : () => logout.mutate(undefined)}
        />
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
