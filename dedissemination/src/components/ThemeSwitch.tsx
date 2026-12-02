import { useI18n } from '../i18n/useI18n'

type Props = {
  theme: 'light' | 'dark'
  onToggle: () => void
}

export function ThemeSwitch({ theme, onToggle }: Props) {
  const { t } = useI18n()
  const next = theme === 'light' ? 'dark' : 'light'

  return (
    <button
      type="button"
      className="theme-switch"
      onClick={onToggle}
      aria-label={t('theme')}
      title={t(`theme.${next}`)}
    >
      {theme === 'light' ? '◐' : '◑'}
      <span>{t(`theme.${theme}`)}</span>
    </button>
  )
}
