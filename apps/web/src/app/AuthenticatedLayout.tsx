import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { isDesktopViewport } from '@/shared/lib/viewport'
import { Header, type HeaderUser } from '@/widgets/header'
import { Sidebar } from '@/widgets/sidebar'

interface AuthenticatedLayoutProps {
  user: HeaderUser
  onHome: () => void
  onSignOut?: () => void
  headerActions?: ReactNode
  children: ReactNode
}

export function AuthenticatedLayout({
  user,
  onHome,
  onSignOut,
  headerActions,
  children,
}: AuthenticatedLayoutProps) {
  const { t } = useTranslation('ui')
  const [sidebarOpen, setSidebarOpen] = useState(isDesktopViewport)
  const [sidebarPinned, setSidebarPinned] = useState(isDesktopViewport)
  const sidebarOverlay = sidebarOpen && !sidebarPinned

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
        onHome={onHome}
        className={sidebarOverlay ? 'inset-y-0 left-0 fixed z-20' : 'top-0 sticky'}
      />
      <div className="min-w-0 flex min-h-screen flex-1 flex-col">
        <Header
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          user={user}
          onSignOut={onSignOut}
          actions={headerActions}
        />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  )
}
