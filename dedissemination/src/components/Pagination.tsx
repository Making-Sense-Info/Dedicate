import { useI18n } from '../i18n/useI18n'

type Props = {
  page: number
  pages: number
  onChange: (page: number) => void
}

export function Pagination({ page, pages, onChange }: Props) {
  const { t } = useI18n()
  if (pages <= 1) return null

  return (
    <nav className="pagination" aria-label={t('home.page', { page, pages })}>
      <button type="button" className="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        {t('home.prev')}
      </button>
      <span className="pagination-status">{t('home.page', { page, pages })}</span>
      <button
        type="button"
        className="ghost"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
      >
        {t('home.next')}
      </button>
    </nav>
  )
}
