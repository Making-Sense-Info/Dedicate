import { useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { LangSwitch } from './components/LangSwitch'
import { SiteFooter } from './components/SiteFooter'
import { ThemeSwitch } from './components/ThemeSwitch'
import { useI18n } from './i18n/useI18n'
import { DatasetPage } from './pages/DatasetPage'
import { HomePage } from './pages/HomePage'
import './App.css'

function resolveInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('dedissemination-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* ignore */
  }
  try {
    if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light'
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark'
  } catch {
    /* ignore */
  }
  return 'dark'
}

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => resolveInitialTheme())
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('dedissemination-theme', theme)
    } catch {
      /* ignore */
    }
  }, [theme])
  return {
    theme,
    toggle: () => setTheme((t) => (t === 'light' ? 'dark' : 'light')),
  }
}

export default function App() {
  const { t } = useI18n()
  const { theme, toggle } = useTheme()

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-name">{t('brand.name')}</span>
        </Link>
        <div className="topbar-actions">
          <LangSwitch />
          <ThemeSwitch theme={theme} onToggle={toggle} />
        </div>
      </header>

      <main className="stage">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/dataset/:id" element={<DatasetPage />} />
        </Routes>
      </main>

      <SiteFooter />
    </div>
  )
}
