import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Pagination } from '../components/Pagination'
import { useI18n } from '../i18n/useI18n'
import { encodeDatasetId, listDatasets, type DatasetSummary } from '../lib/dcat'

const SEARCH_DEBOUNCE_MS = 500

export function HomePage() {
  const { t, locale } = useI18n()
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number(params.get('page') || 1) || 1)
  const q = params.get('q') || ''

  const [search, setSearch] = useState(q)
  const [items, setItems] = useState<DatasetSummary[]>([])
  const [total, setTotal] = useState(0)
  const [pageSize, setPageSize] = useState(12)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSearch(q)
  }, [q])

  useEffect(() => {
    const next = search.trim()
    if (next === q.trim()) return
    const timer = window.setTimeout(() => {
      setParams((prev) => {
        const sp = new URLSearchParams(prev)
        if (next) sp.set('q', next)
        else sp.delete('q')
        sp.delete('page')
        return sp
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [search, q, setParams])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    setError(null)
    listDatasets(page, q, locale)
      .then((res) => {
        if (cancelled) return
        setItems(res.items)
        setTotal(res.total)
        setPageSize(res.pageSize)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setItems([])
        setTotal(0)
        setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [page, q, locale])

  const pages = Math.max(1, Math.ceil(total / pageSize) || 1)

  function goPage(next: number) {
    const sp = new URLSearchParams(params)
    if (next <= 1) sp.delete('page')
    else sp.set('page', String(next))
    setParams(sp)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <section className="home animate-in">
      <header className="hero">
        <p className="eyebrow">{t('home.eyebrow')}</p>
        <h1>{t('home.title')}</h1>
        <p className="lead">{t('home.lead')}</p>
      </header>

      <div className="search-bar">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('home.search')}
          aria-label={t('home.search')}
        />
      </div>

      <div className="list-meta">
        <span>
          {t(total === 1 ? 'home.count' : 'home.count_plural', { count: total })}
        </span>
      </div>

      {busy && <p className="muted">{t('home.loading')}</p>}
      {error && (
        <pre className="error">
          {t('home.error')}
          {'\n'}
          {error}
        </pre>
      )}
      {!busy && !error && items.length === 0 && <p className="muted">{t('home.empty')}</p>}

      <ul className="dataset-grid">
        {items.map((ds) => (
          <li key={ds.id}>
            <Link className="dataset-card" to={`/dataset/${encodeDatasetId(ds.id)}`}>
              <span className="dataset-card-k">{ds.publisher || 'Dataset'}</span>
              <strong>{ds.title}</strong>
              {ds.description && <p>{ds.description}</p>}
              <span className="dataset-card-cta">{t('home.open')} →</span>
            </Link>
          </li>
        ))}
      </ul>

      <Pagination page={Math.min(page, pages)} pages={pages} onChange={goPage} />
    </section>
  )
}
