import type { DatasetDetail } from './dcat'

/** HealthDCAT-AP R8 Dataset checklist (aligned with Dedicate model-mapping). */
export type QualityLevel = 'mandatory' | 'recommended' | 'other'

export type QualityTraffic = 'green' | 'orange' | 'red'

export type QualityCheck = {
  id: string
  level: QualityLevel
  present: boolean
}

export type QualityTier = {
  level: QualityLevel
  present: number
  total: number
  ratio: number
  traffic: QualityTraffic
  missing: string[]
}

export type QualityReport = {
  tiers: QualityTier[]
  checks: QualityCheck[]
}

function trafficFor(ratio: number): QualityTraffic {
  if (ratio >= 1) return 'green'
  if (ratio >= 0.5) return 'orange'
  return 'red'
}

function has(v: unknown): boolean {
  if (v == null) return false
  if (typeof v === 'boolean') return v
  if (typeof v === 'string') return v.trim().length > 0
  if (Array.isArray(v)) return v.length > 0
  return true
}

/**
 * Score Dataset presence against HealthDCAT-AP Release 8 Dataset property groups.
 * @see https://data.health.europa.eu/healthdcat-ap/releases/release-8/
 */
export function assessQuality(d: DatasetDetail): QualityReport {
  const structured = d.hasStructuredData === true || d.tables.length > 0

  const checks: QualityCheck[] = [
    // Mandatory
    { id: 'dct:title', level: 'mandatory', present: has(d.title) },
    { id: 'dct:description', level: 'mandatory', present: has(d.description) },
    { id: 'dct:identifier', level: 'mandatory', present: has(d.identifiers) },
    { id: 'dct:accessRights', level: 'mandatory', present: has(d.accessRights) },
    { id: 'dcatap:applicableLegislation', level: 'mandatory', present: has(d.legislation) },
    { id: 'healthdcatap:healthCategory', level: 'mandatory', present: has(d.healthCategories) },
    { id: 'healthdcatap:hdab', level: 'mandatory', present: has(d.hdab) },
    {
      id: 'healthdcatap:hasStructuredData',
      level: 'mandatory',
      present: d.hasStructuredData !== null || structured,
    },
    {
      id: 'healthdcatap:hasVariables',
      level: 'mandatory',
      // Mandatory whenever structured data is true
      present: !structured || d.tables.length > 0,
    },

    // Recommended
    { id: 'dct:publisher', level: 'recommended', present: has(d.publishers) },
    { id: 'dcat:contactPoint', level: 'recommended', present: has(d.contacts) },
    { id: 'dcat:distribution', level: 'recommended', present: has(d.distributions) },
    { id: 'dcat:keyword', level: 'recommended', present: has(d.keywords) },
    { id: 'dcat:theme', level: 'recommended', present: has(d.themes) },
    { id: 'dct:language', level: 'recommended', present: has(d.languages) },
    { id: 'dct:accrualPeriodicity', level: 'recommended', present: d.hasAccrualPeriodicity },
    { id: 'dct:spatial', level: 'recommended', present: has(d.spatial) },
    { id: 'dct:temporal', level: 'recommended', present: has(d.temporal) },
    { id: 'dct:modified', level: 'recommended', present: has(d.modified) },
    { id: 'dct:conformsTo', level: 'recommended', present: has(d.conformsTo) },
    { id: 'dct:creator', level: 'recommended', present: has(d.creators) },
    { id: 'dct:type', level: 'recommended', present: d.hasDatasetType },
    { id: 'dcat:version', level: 'recommended', present: has(d.version) },
    { id: 'dcat:temporalResolution', level: 'recommended', present: d.hasTemporalResolution },
    { id: 'dct:issued', level: 'recommended', present: has(d.issued) },

    // Other (profile extensions commonly used)
    { id: 'dct:source', level: 'other', present: d.hasSource },
    { id: 'dct:provenance', level: 'other', present: d.hasProvenance },
    { id: 'dct:license', level: 'other', present: has(d.licenses) },
    { id: 'healthdcatap:hasCodingSystem', level: 'other', present: has(d.codingSystems) },
    { id: 'csvw:table', level: 'other', present: d.tables.length > 0 },
  ]

  const levels: QualityLevel[] = ['mandatory', 'recommended', 'other']
  const tiers = levels.map((level) => {
    const group = checks.filter((c) => c.level === level)
    const present = group.filter((c) => c.present).length
    const total = group.length
    const ratio = total ? present / total : 1
    return {
      level,
      present,
      total,
      ratio,
      traffic: trafficFor(ratio),
      missing: group.filter((c) => !c.present).map((c) => c.id),
    }
  })

  return { tiers, checks }
}
