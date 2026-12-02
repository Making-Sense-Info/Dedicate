export type SparqlBinding = Record<
  string,
  { type: string; value: string; 'xml:lang'?: string; datatype?: string }
>

export type SparqlSelectResult = {
  head: { vars: string[] }
  results: { bindings: SparqlBinding[] }
}

const PREFIXES = `
PREFIX dcat: <http://www.w3.org/ns/dcat#>
PREFIX dct: <http://purl.org/dc/terms/>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX vcard: <http://www.w3.org/2006/vcard/ns#>
PREFIX csvw: <http://www.w3.org/ns/csvw#>
PREFIX healthdcatap: <http://healthdataportal.eu/ns/health#>
PREFIX dcatap: <http://data.europa.eu/r5r/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
`

/** SPARQL endpoint proxied by Vite (`/sparql` → triple store). */
export async function sparqlSelect(query: string): Promise<SparqlSelectResult> {
  const body = new URLSearchParams()
  body.set('query', `${PREFIXES}\n${query}`)

  const res = await fetch('/sparql', {
    method: 'POST',
    headers: {
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    body,
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`SPARQL ${res.status}: ${text.slice(0, 400) || res.statusText}`)
  }
  return res.json()
}

export function bindingValue(b: SparqlBinding | undefined, key: string): string | null {
  const cell = b?.[key]
  return cell?.value ?? null
}

export function bindingLang(b: SparqlBinding | undefined, key: string): string | null {
  return b?.[key]?.['xml:lang'] ?? null
}

export function shortIri(value: string): string {
  if (value.startsWith('_:')) return value
  const hash = value.lastIndexOf('#')
  const slash = value.lastIndexOf('/')
  const i = Math.max(hash, slash)
  return i >= 0 && i < value.length - 1 ? value.slice(i + 1) : value
}

/** Prefer a literal matching `locale`, else any, else null. */
export function pickLocalized(
  rows: { value: string; lang: string | null }[],
  locale: string,
): string | null {
  if (!rows.length) return null
  const primary = locale.toLowerCase().split('-')[0]
  const exact = rows.find((r) => r.lang?.toLowerCase() === primary)
  if (exact) return exact.value
  const bare = rows.find((r) => !r.lang)
  if (bare) return bare.value
  return rows[0]?.value ?? null
}

export const pageSize = Math.max(1, Number(import.meta.env.VITE_PAGE_SIZE || 12) || 12)
