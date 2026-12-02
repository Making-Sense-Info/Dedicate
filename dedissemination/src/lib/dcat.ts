import type { Locale } from '../i18n/types'
import {
  bindingLang,
  bindingValue,
  pageSize,
  pickLocalized,
  shortIri,
  sparqlSelect,
  type SparqlBinding,
} from './sparql'

export type DatasetSummary = {
  id: string
  title: string
  description: string | null
  publisher: string | null
  modified: string | null
}

export type LabeledValue = {
  value: string
  label: string
}

export type DistributionView = {
  id: string
  title: string | null
  accessURL: string | null
  downloadURL: string | null
  format: string | null
  mediaType: string | null
}

export type ColumnView = {
  id: string
  name: string | null
  title: string | null
  datatype: string | null
  description: string | null
}

export type TableView = {
  id: string
  title: string | null
  columns: ColumnView[]
}

export type DatasetDetail = {
  id: string
  title: string
  description: string | null
  identifiers: string[]
  publishers: LabeledValue[]
  creators: LabeledValue[]
  contacts: string[]
  themes: LabeledValue[]
  keywords: string[]
  languages: string[]
  version: string | null
  issued: string | null
  modified: string | null
  accessRights: LabeledValue[]
  licenses: LabeledValue[]
  conformsTo: LabeledValue[]
  spatial: string[]
  temporal: string[]
  legislation: LabeledValue[]
  healthCategories: LabeledValue[]
  codingSystems: LabeledValue[]
  hdab: string | null
  distributions: DistributionView[]
  tables: TableView[]
  /** Presence flags for HealthDCAT-AP quality scoring */
  hasStructuredData: boolean | null
  hasAccrualPeriodicity: boolean
  hasDatasetType: boolean
  hasTemporalResolution: boolean
  hasSource: boolean
  hasProvenance: boolean
}

function collectLocalized(
  rows: SparqlBinding[],
  valueKey: string,
  locale: Locale,
): string | null {
  const vals = rows
    .map((b) => ({
      value: bindingValue(b, valueKey) ?? '',
      lang: bindingLang(b, valueKey),
    }))
    .filter((v) => v.value)
  return pickLocalized(vals, locale)
}

function uniqueStrings(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))]
}

function labelOrShort(iri: string, label: string | null): LabeledValue {
  return { value: iri, label: label?.trim() || shortIri(iri) }
}

export async function countDatasets(search: string): Promise<number> {
  const filter = search.trim()
    ? `
    FILTER(
      CONTAINS(LCASE(STR(?dataset)), LCASE(${JSON.stringify(search.trim())})) ||
      EXISTS {
        ?dataset dct:title|dct:identifier ?hit .
        FILTER(CONTAINS(LCASE(STR(?hit)), LCASE(${JSON.stringify(search.trim())})))
      }
    )`
    : ''

  const res = await sparqlSelect(`
SELECT (COUNT(DISTINCT ?dataset) AS ?count) WHERE {
  ?dataset a dcat:Dataset .
  ${filter}
}`)
  const raw = bindingValue(res.results.bindings[0], 'count')
  return Number(raw || 0)
}

export async function listDatasets(
  page: number,
  search: string,
  locale: Locale,
): Promise<{ total: number; items: DatasetSummary[]; pageSize: number }> {
  const total = await countDatasets(search)
  const offset = Math.max(0, (page - 1) * pageSize)
  const filter = search.trim()
    ? `
    FILTER(
      CONTAINS(LCASE(STR(?dataset)), LCASE(${JSON.stringify(search.trim())})) ||
      EXISTS {
        ?dataset dct:title|dct:identifier ?hit .
        FILTER(CONTAINS(LCASE(STR(?hit)), LCASE(${JSON.stringify(search.trim())})))
      }
    )`
    : ''

  // Paginate on distinct dataset IRIs first — bilingual title/description
  // OPTIONALs explode the row count and would otherwise truncate the page (e.g. 3 datasets → 2 cards).
  const res = await sparqlSelect(`
SELECT ?dataset ?title ?description ?publisherName ?modified WHERE {
  {
    SELECT DISTINCT ?dataset WHERE {
      ?dataset a dcat:Dataset .
      ${filter}
    }
    ORDER BY STR(?dataset)
    LIMIT ${pageSize} OFFSET ${offset}
  }
  OPTIONAL { ?dataset dct:title ?title }
  OPTIONAL { ?dataset dct:description ?description }
  OPTIONAL {
    ?dataset dct:publisher ?pub .
    OPTIONAL { ?pub foaf:name ?publisherName }
  }
  OPTIONAL { ?dataset dct:modified ?modified }
}`)

  const byId = new Map<string, SparqlBinding[]>()
  const order: string[] = []
  for (const b of res.results.bindings) {
    const id = bindingValue(b, 'dataset')
    if (!id) continue
    if (!byId.has(id)) {
      byId.set(id, [])
      order.push(id)
    }
    byId.get(id)!.push(b)
  }

  const items: DatasetSummary[] = order.map((id) => {
    const rows = byId.get(id)!
    return {
      id,
      title: collectLocalized(rows, 'title', locale) || shortIri(id),
      description: collectLocalized(rows, 'description', locale),
      publisher: collectLocalized(rows, 'publisherName', locale),
      modified: uniqueStrings(rows.map((r) => bindingValue(r, 'modified')))[0] ?? null,
    }
  })

  return { total, items, pageSize }
}

export async function fetchDatasetDetail(id: string, locale: Locale): Promise<DatasetDetail | null> {
  const iri = id.includes('<') ? id : `<${id}>`

  const meta = await sparqlSelect(`
SELECT ?p ?o ?name ?label WHERE {
  ${iri} ?p ?o .
  OPTIONAL { ?o foaf:name|vcard:fn|rdfs:label|skos:prefLabel ?name }
  OPTIONAL { ?o rdfs:label|skos:prefLabel ?label }
}
`)

  const typed = await sparqlSelect(`SELECT ?x WHERE { ${iri} a dcat:Dataset . BIND(${iri} AS ?x) } LIMIT 1`)
  if (!typed.results.bindings.length) return null

  const lit = (pred: string) =>
    collectLocalized(
      meta.results.bindings.filter((b) => bindingValue(b, 'p') === pred),
      'o',
      locale,
    )

  const allLit = (pred: string) =>
    uniqueStrings(
      meta.results.bindings
        .filter((b) => bindingValue(b, 'p') === pred)
        .map((b) => bindingValue(b, 'o')),
    )

  const labeled = (pred: string): LabeledValue[] => {
    const map = new Map<string, string | null>()
    for (const b of meta.results.bindings) {
      if (bindingValue(b, 'p') !== pred) continue
      const o = bindingValue(b, 'o')
      if (!o) continue
      const name = bindingValue(b, 'name') || bindingValue(b, 'label')
      if (!map.has(o) || (name && !map.get(o))) map.set(o, name)
    }
    return [...map.entries()].map(([value, label]) => labelOrShort(value, label))
  }

  const DCT = 'http://purl.org/dc/terms/'
  const DCAT = 'http://www.w3.org/ns/dcat#'
  const HD = 'http://healthdataportal.eu/ns/health#'
  const R5R = 'http://data.europa.eu/r5r/'

  const title = lit(`${DCT}title`) || shortIri(id)
  const description = lit(`${DCT}description`)

  const distRes = await sparqlSelect(`
SELECT ?dist ?title ?accessURL ?downloadURL ?format ?mediaType WHERE {
  ${iri} dcat:distribution ?dist .
  OPTIONAL { ?dist dct:title ?title }
  OPTIONAL { ?dist dcat:accessURL ?accessURL }
  OPTIONAL { ?dist dcat:downloadURL ?downloadURL }
  OPTIONAL { ?dist dct:format ?format }
  OPTIONAL { ?dist dcat:mediaType ?mediaType }
}`)

  const distMap = new Map<string, SparqlBinding[]>()
  for (const b of distRes.results.bindings) {
    const did = bindingValue(b, 'dist')
    if (!did) continue
    if (!distMap.has(did)) distMap.set(did, [])
    distMap.get(did)!.push(b)
  }
  const distributions: DistributionView[] = [...distMap.entries()].map(([did, rows]) => ({
    id: did,
    title: collectLocalized(rows, 'title', locale),
    accessURL: uniqueStrings(rows.map((r) => bindingValue(r, 'accessURL')))[0] ?? null,
    downloadURL: uniqueStrings(rows.map((r) => bindingValue(r, 'downloadURL')))[0] ?? null,
    format: uniqueStrings(rows.map((r) => bindingValue(r, 'format')))[0] ?? null,
    mediaType: uniqueStrings(rows.map((r) => bindingValue(r, 'mediaType')))[0] ?? null,
  }))

  const tablesRes = await sparqlSelect(`
SELECT ?table ?tableTitle ?column ?colName ?colTitle ?colType ?colDesc WHERE {
  ${iri} healthdcatap:hasVariables ?tg .
  ?tg csvw:table ?table .
  OPTIONAL { ?table dct:title|rdfs:label|csvw:name ?tableTitle }
  OPTIONAL {
    ?table csvw:column ?column .
    OPTIONAL { ?column csvw:name ?colName }
    OPTIONAL { ?column csvw:title ?colTitle }
    OPTIONAL { ?column csvw:datatype ?colType }
    OPTIONAL { ?column dct:description ?colDesc }
  }
}`)

  const tableMap = new Map<string, { titles: SparqlBinding[]; cols: Map<string, SparqlBinding[]> }>()
  for (const b of tablesRes.results.bindings) {
    const tid = bindingValue(b, 'table')
    if (!tid) continue
    if (!tableMap.has(tid)) tableMap.set(tid, { titles: [], cols: new Map() })
    const entry = tableMap.get(tid)!
    entry.titles.push(b)
    const cid = bindingValue(b, 'column')
    if (cid) {
      if (!entry.cols.has(cid)) entry.cols.set(cid, [])
      entry.cols.get(cid)!.push(b)
    }
  }

  const tables: TableView[] = [...tableMap.entries()].map(([tid, entry]) => ({
    id: tid,
    title: collectLocalized(entry.titles, 'tableTitle', locale) || shortIri(tid),
    columns: [...entry.cols.entries()].map(([cid, rows]) => ({
      id: cid,
      name: collectLocalized(rows, 'colName', locale),
      title: collectLocalized(rows, 'colTitle', locale),
      datatype: uniqueStrings(rows.map((r) => bindingValue(r, 'colType')))[0] ?? null,
      description: collectLocalized(rows, 'colDesc', locale),
    })),
  }))

  const hdabRows = meta.results.bindings.filter(
    (b) => bindingValue(b, 'p') === `${HD}hdab`,
  )
  const hdab =
    collectLocalized(hdabRows, 'name', locale) ||
    collectLocalized(hdabRows, 'label', locale) ||
    bindingValue(hdabRows[0], 'o')

  const contactEmails = uniqueStrings(
    meta.results.bindings
      .filter((b) => {
        const p = bindingValue(b, 'p')
        return p === `${DCAT}contactPoint` || p?.includes('contact')
      })
      .map((b) => bindingValue(b, 'name') || bindingValue(b, 'o')),
  )

  // Enrich contacts via a small follow-up query
  const contactRes = await sparqlSelect(`
SELECT ?email ?fn ?url WHERE {
  OPTIONAL {
    ${iri} dcat:contactPoint ?c .
    OPTIONAL { ?c vcard:hasEmail ?email }
    OPTIONAL { ?c vcard:fn ?fn }
    OPTIONAL { ?c vcard:hasURL ?url }
  }
}`)
  const contacts = uniqueStrings([
    ...contactEmails,
    ...contactRes.results.bindings.flatMap((b) => [
      bindingValue(b, 'fn'),
      bindingValue(b, 'email'),
      bindingValue(b, 'url'),
    ]),
  ])

  const hasPred = (pred: string) =>
    meta.results.bindings.some((b) => bindingValue(b, 'p') === pred)

  const structuredRaw = allLit(`${HD}hasStructuredData`)[0]
  const hasStructuredData =
    structuredRaw == null
      ? tables.length > 0
        ? true
        : null
      : /^(true|1)$/i.test(structuredRaw)

  return {
    id,
    title,
    description,
    identifiers: allLit(`${DCT}identifier`),
    publishers: labeled(`${DCT}publisher`),
    creators: labeled(`${DCT}creator`),
    contacts,
    themes: labeled(`${DCAT}theme`),
    keywords: allLit(`${DCAT}keyword`).map((k) => k.replace(/@[a-z]{2}(-[A-Z]{2})?$/i, '')),
    languages: allLit(`${DCT}language`),
    version: lit(`${DCAT}version`) || lit(`${DCT}hasVersion`),
    issued: lit(`${DCT}issued`),
    modified: lit(`${DCT}modified`),
    accessRights: labeled(`${DCT}accessRights`),
    licenses: labeled(`${DCT}license`),
    conformsTo: labeled(`${DCT}conformsTo`),
    spatial: allLit(`${DCT}spatial`),
    temporal: allLit(`${DCT}temporal`),
    legislation: labeled(`${R5R}applicableLegislation`),
    healthCategories: labeled(`${HD}healthCategory`),
    codingSystems: labeled(`${HD}hasCodingSystem`),
    hdab: hdab ? (hdab.startsWith('http') || hdab.startsWith('urn:') ? shortIri(hdab) : hdab) : null,
    distributions,
    tables,
    hasStructuredData,
    hasAccrualPeriodicity: hasPred(`${DCT}accrualPeriodicity`),
    hasDatasetType: hasPred(`${DCT}type`),
    hasTemporalResolution: hasPred(`${DCAT}temporalResolution`),
    hasSource: hasPred(`${DCT}source`),
    hasProvenance: hasPred(`${DCT}provenance`),
  }
}

export function encodeDatasetId(id: string): string {
  return encodeURIComponent(id)
}

export function decodeDatasetId(param: string): string {
  return decodeURIComponent(param)
}
