import type { Locale } from './types'

export const LOCALE_STORAGE_KEY = 'dedissemination-locale'

export function isLocale(value: string | null | undefined): value is Locale {
  return value === 'en' || value === 'fr'
}

export function readStoredLocale(): Locale | null {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
    return isLocale(saved) ? saved : null
  } catch {
    return null
  }
}

export function writeStoredLocale(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    /* ignore */
  }
}

/** Last saved locale, otherwise English. */
export function resolveInitialLocale(): Locale {
  return readStoredLocale() ?? 'en'
}

export function translate(
  dict: Record<string, string>,
  key: string,
  vars?: Record<string, string | number>,
): string {
  let out = dict[key] ?? key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{{${k}}}`, String(v))
    }
  }
  return out
}
