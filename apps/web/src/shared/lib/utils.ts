export { cn } from 'cn'

const FALLBACK_INITIAL = '?'

export function getInitial(name: string, preferredInitial?: string): string {
  const [first] = Array.from(preferredInitial?.trim() || name.trim())

  return first?.toLocaleUpperCase() ?? FALLBACK_INITIAL
}

export function hasRenderableContent(value: unknown): boolean {
  return value !== null && value !== undefined && value !== false && value !== ''
}
