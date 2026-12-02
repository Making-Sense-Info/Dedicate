import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QualityMeter } from '../components/QualityMeter'
import { useI18n } from '../i18n/useI18n'
import { decodeDatasetId, fetchDatasetDetail, type DatasetDetail } from '../lib/dcat'
import { shortIri } from '../lib/sparql'

function ValueList({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <ul className="chip-list">
      {items.map((v) => (
        <li key={v}>
          <code title={v}>{v.startsWith('http') || v.startsWith('urn:') ? shortIri(v) : v}</code>
        </li>
      ))}
    </ul>
  )
}

function LabeledList({
  items,
}: {
  items: { value: string; label: string }[]
}) {
  if (!items.length) return null
  return (
    <ul className="chip-list">
      {items.map((v) => (
        <li key={v.value}>
          <a href={v.value} target="_blank" rel="noreferrer" title={v.value}>
            {v.label}
          </a>
        </li>
      ))}
    </ul>
  )
}

export function DatasetPage() {
  const { t, locale } = useI18n()
  const { id: rawId } = useParams()
  const id = rawId ? decodeDatasetId(rawId) : ''

  const [data, setData] = useState<DatasetDetail | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setBusy(true)
    setError(null)
    fetchDatasetDetail(id, locale)
      .then((res) => {
        if (cancelled) return
        setData(res)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setData(null)
        setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [id, locale])

  return (
    <section className="dataset-page animate-in">
      <p className="crumb">
        <Link to="/">{t('nav.back')}</Link>
      </p>

      {busy && <p className="muted">{t('dataset.loading')}</p>}
      {error && (
        <pre className="error">
          {t('dataset.error')}
          {'\n'}
          {error}
        </pre>
      )}
      {!busy && !error && !data && <p className="muted">{t('dataset.notFound')}</p>}

      {data && (
        <>
          <header className="dataset-hero">
            <p className="eyebrow">{t('home.eyebrow')}</p>
            <h1>{data.title}</h1>
            {data.description && <p className="lead">{data.description}</p>}
            <p className="iri">
              <span>{t('dataset.iri')}</span>
              <code title={data.id}>{data.id}</code>
            </p>
          </header>

          <div className="detail-grid">
            <section className="detail-block">
              <h2>{t('dataset.about')}</h2>
              <dl className="kv">
                {data.publishers.length > 0 && (
                  <>
                    <dt>{t('dataset.publisher')}</dt>
                    <dd>
                      <LabeledList items={data.publishers} />
                    </dd>
                  </>
                )}
                {data.creators.length > 0 && (
                  <>
                    <dt>{t('dataset.creator')}</dt>
                    <dd>
                      <LabeledList items={data.creators} />
                    </dd>
                  </>
                )}
                {data.contacts.length > 0 && (
                  <>
                    <dt>{t('dataset.contact')}</dt>
                    <dd>
                      <ValueList items={data.contacts} />
                    </dd>
                  </>
                )}
                {data.version && (
                  <>
                    <dt>{t('dataset.version')}</dt>
                    <dd>{data.version}</dd>
                  </>
                )}
                {data.issued && (
                  <>
                    <dt>{t('dataset.issued')}</dt>
                    <dd>{data.issued}</dd>
                  </>
                )}
                {data.modified && (
                  <>
                    <dt>{t('dataset.modified')}</dt>
                    <dd>{data.modified}</dd>
                  </>
                )}
                {data.languages.length > 0 && (
                  <>
                    <dt>{t('dataset.language')}</dt>
                    <dd>
                      <ValueList items={data.languages} />
                    </dd>
                  </>
                )}
                {data.hdab && (
                  <>
                    <dt>{t('dataset.hdab')}</dt>
                    <dd>{data.hdab}</dd>
                  </>
                )}
              </dl>
            </section>

            <section className="detail-block">
              <h2>{t('dataset.identifiers')}</h2>
              {data.identifiers.length ? <ValueList items={data.identifiers} /> : <p className="muted">—</p>}
              <h3 className="detail-sub">{t('quality.title')}</h3>
              <QualityMeter data={data} />
            </section>

            <section className="detail-block">
              <h2>{t('dataset.themes')}</h2>
              <LabeledList items={data.themes} />
              <ValueList items={data.keywords} />
              {!data.themes.length && !data.keywords.length && <p className="muted">—</p>}
            </section>

            <section className="detail-block">
              <h2>{t('dataset.rights')}</h2>
              <dl className="kv">
                {data.accessRights.length > 0 && (
                  <>
                    <dt>{t('dataset.accessRights')}</dt>
                    <dd>
                      <LabeledList items={data.accessRights} />
                    </dd>
                  </>
                )}
                {data.licenses.length > 0 && (
                  <>
                    <dt>{t('dataset.license')}</dt>
                    <dd>
                      <LabeledList items={data.licenses} />
                    </dd>
                  </>
                )}
                {data.conformsTo.length > 0 && (
                  <>
                    <dt>{t('dataset.conformsTo')}</dt>
                    <dd>
                      <LabeledList items={data.conformsTo} />
                    </dd>
                  </>
                )}
                {data.legislation.length > 0 && (
                  <>
                    <dt>{t('dataset.legislation')}</dt>
                    <dd>
                      <LabeledList items={data.legislation} />
                    </dd>
                  </>
                )}
                {data.healthCategories.length > 0 && (
                  <>
                    <dt>{t('dataset.healthCategory')}</dt>
                    <dd>
                      <LabeledList items={data.healthCategories} />
                    </dd>
                  </>
                )}
                {data.codingSystems.length > 0 && (
                  <>
                    <dt>{t('dataset.codingSystem')}</dt>
                    <dd>
                      <LabeledList items={data.codingSystems} />
                    </dd>
                  </>
                )}
              </dl>
            </section>

            {(data.spatial.length > 0 || data.temporal.length > 0) && (
              <section className="detail-block">
                <h2>{t('dataset.spatial')}</h2>
                <ValueList items={[...data.spatial, ...data.temporal]} />
              </section>
            )}
          </div>

          <section className="detail-block wide">
            <h2>{t('dataset.distributions')}</h2>
            {!data.distributions.length && <p className="muted">{t('dataset.noDistributions')}</p>}
            <ul className="dist-list">
              {data.distributions.map((d) => (
                <li key={d.id}>
                  <strong>{d.title || shortIri(d.id)}</strong>
                  <div className="dist-meta">
                    {d.format && <code>{shortIri(d.format)}</code>}
                    {d.mediaType && <code>{d.mediaType}</code>}
                    {d.accessURL && (
                      <a href={d.accessURL} target="_blank" rel="noreferrer">
                        accessURL
                      </a>
                    )}
                    {d.downloadURL && (
                      <a href={d.downloadURL} target="_blank" rel="noreferrer">
                        downloadURL
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="detail-block wide">
            <h2>{t('dataset.structure')}</h2>
            {!data.tables.length && <p className="muted">{t('dataset.noStructure')}</p>}
            {data.tables.map((table, i) => (
              <div key={table.id} id={`table-${i}`} className="table-block">
                <h3>
                  <span className="table-badge">{t('dataset.table')}</span>
                  {table.title}
                  <span className="muted">
                    {' '}
                    ·{' '}
                    {t(
                      table.columns.length === 1 ? 'dataset.columns' : 'dataset.columns_plural',
                      { count: table.columns.length },
                    )}
                  </span>
                </h3>
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('dataset.column.name')}</th>
                        <th>{t('dataset.column.title')}</th>
                        <th>{t('dataset.column.datatype')}</th>
                        <th>{t('dataset.column.description')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {table.columns.map((col) => (
                        <tr key={col.id}>
                          <td>
                            <code>{col.name || shortIri(col.id)}</code>
                          </td>
                          <td>{col.title || '—'}</td>
                          <td>{col.datatype || '—'}</td>
                          <td>{col.description || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </section>
  )
}
