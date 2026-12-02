import { useEffect, useId, useRef, useState } from 'react'
import { useI18n } from '../i18n/useI18n'
import { assessQuality, type QualityTraffic } from '../lib/quality'
import type { DatasetDetail } from '../lib/dcat'

type Props = {
  data: DatasetDetail
}

type MissingDialog = {
  level: string
  missing: string[]
}

const RING_SIZE = 44
const RING_STROKE = 4.5
const RING_R = (RING_SIZE - RING_STROKE) / 2 - 1.25
const RING_C = 2 * Math.PI * RING_R

function RatioRing({
  ratio,
  traffic,
  label,
}: {
  ratio: number
  traffic: QualityTraffic
  label: string
}) {
  const clamped = Math.min(1, Math.max(0, ratio))
  const dash = RING_C * clamped
  return (
    <svg
      className={`quality-ring sev-${traffic}`}
      width={RING_SIZE}
      height={RING_SIZE}
      viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <circle
        className="quality-ring-rim"
        cx={RING_SIZE / 2}
        cy={RING_SIZE / 2}
        r={RING_R + RING_STROKE / 2 + 0.6}
        fill="none"
      />
      <circle
        className="quality-ring-track"
        cx={RING_SIZE / 2}
        cy={RING_SIZE / 2}
        r={RING_R}
        fill="none"
        strokeWidth={RING_STROKE}
      />
      <circle
        className="quality-ring-meter"
        cx={RING_SIZE / 2}
        cy={RING_SIZE / 2}
        r={RING_R}
        fill="none"
        strokeWidth={RING_STROKE}
        strokeDasharray={`${dash} ${RING_C}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
      />
    </svg>
  )
}

export function QualityMeter({ data }: Props) {
  const { t } = useI18n()
  const report = assessQuality(data)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [open, setOpen] = useState<MissingDialog | null>(null)

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (open) {
      if (!el.open) el.showModal()
    } else if (el.open) {
      el.close()
    }
  }, [open])

  return (
    <div className="quality-meter">
      <p className="quality-intro">
        {t('quality.intro')}{' '}
        <a
          href="https://data.health.europa.eu/healthdcat-ap/releases/release-8/"
          target="_blank"
          rel="noreferrer"
        >
          HealthDCAT-AP R8
        </a>
      </p>
      <ul className="quality-tiers">
        {report.tiers.map((tier) => {
          const pct = Math.round(tier.ratio * 100)
          const label = t(`quality.${tier.level}`, {
            present: tier.present,
            total: tier.total,
            pct,
          })
          return (
            <li key={tier.level}>
              <RatioRing
                ratio={tier.ratio}
                traffic={tier.traffic}
                label={label}
              />
              <div className="quality-tier-text">
                <strong>{t(`quality.level.${tier.level}`)}</strong>
                <span>
                  {tier.present}/{tier.total} · {pct}%
                </span>
                {tier.missing.length > 0 && (
                  <button
                    type="button"
                    className="quality-missing"
                    onClick={() =>
                      setOpen({ level: tier.level, missing: tier.missing })
                    }
                  >
                    {t('quality.missing', { count: tier.missing.length })}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <dialog
        ref={dialogRef}
        className="quality-dialog"
        aria-labelledby={titleId}
        onClose={() => setOpen(null)}
        onCancel={() => setOpen(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(null)
        }}
      >
        {open && (
          <div className="quality-dialog-panel">
            <header className="quality-dialog-head">
              <h2 id={titleId}>
                {t('quality.missingTitle', {
                  level: t(`quality.level.${open.level}`),
                })}
              </h2>
              <button
                type="button"
                className="quality-dialog-close"
                onClick={() => setOpen(null)}
              >
                {t('quality.close')}
              </button>
            </header>
            <ul className="quality-missing-list">
              {open.missing.map((id) => (
                <li key={id}>
                  <code>{id}</code>
                </li>
              ))}
            </ul>
          </div>
        )}
      </dialog>
    </div>
  )
}
