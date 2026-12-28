import { useTranslation } from 'react-i18next'

export function useFormatBoardUpdate() {
  const { t, i18n } = useTranslation('ui')
  const dateFormatter = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
    day: 'numeric',
    month: 'long',
  })
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)

  return (updatedAt: string) => {
    const updated = new Date(updatedAt)
    const day = updated.toDateString()
    if (day === today.toDateString()) return t('boards.updatedToday')
    if (day === yesterday.toDateString()) return t('boards.updatedYesterday')
    return t('boards.updatedAt', { date: dateFormatter.format(updated) })
  }
}
