import type { ReactNode } from 'react'

interface CatalogMessageProps {
  title: string
  description: string
  role: 'status' | 'alert'
  children?: ReactNode
}

export function CatalogMessage({ title, description, role, children }: CatalogMessageProps) {
  return (
    <div className="min-h-74 gap-4 px-4 py-8 flex flex-col items-center justify-center text-center">
      <div role={role} className="gap-2 grid">
        <h2 className="text-subhead font-semibold">{title}</h2>
        <p className="text-body text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}
