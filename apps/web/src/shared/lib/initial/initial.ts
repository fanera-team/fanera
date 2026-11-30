const FALLBACK_INITIAL = '?'

// Array.from разбивает строку на кодовые точки, поэтому эмодзи остается инициалом
export function getInitial(name: string, preferredInitial?: string): string {
  const [first] = Array.from(preferredInitial?.trim() || name.trim())

  return first?.toLocaleUpperCase() ?? FALLBACK_INITIAL
}
