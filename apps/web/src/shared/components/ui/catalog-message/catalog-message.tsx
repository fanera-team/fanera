import { cva } from 'class-variance-authority'
import type { ReactNode } from 'react'

const messageText = cva('gap-2 grid', {
  variants: {
    size: {
      m: '[&>h2]:text-subhead [&>h2]:font-semibold [&>p]:text-body',
      l: '[&>h2]:text-section [&>h2]:font-medium [&>p]:text-subhead',
    },
  },
  defaultVariants: { size: 'm' },
})

interface CatalogMessageProps {
  title: string
  description: string
  role: 'status' | 'alert'
  size?: 'm' | 'l'
  children?: ReactNode
}

export function CatalogMessage({ title, description, role, size, children }: CatalogMessageProps) {
  return (
    <div className="min-h-74 gap-4 px-4 py-8 flex flex-col items-center justify-center text-center">
      <div role={role} className={messageText({ size })}>
        <h2>{title}</h2>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}
