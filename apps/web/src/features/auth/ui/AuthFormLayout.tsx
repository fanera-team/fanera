import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { routes } from '@/shared/config/routes'

interface AuthFormLayoutProps {
  title: string
  alternatePath: (typeof routes)['login' | 'register']
  alternateLabel: string
  children: ReactNode
}

export function AuthFormLayout({
  title,
  alternatePath,
  alternateLabel,
  children,
}: AuthFormLayoutProps) {
  return (
    <main className="bg-background text-foreground p-4 grid min-h-screen place-items-center">
      <div className="max-w-sm gap-6 grid w-full">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
        <Link className="text-primary text-sm underline" to={alternatePath}>
          {alternateLabel}
        </Link>
      </div>
    </main>
  )
}
