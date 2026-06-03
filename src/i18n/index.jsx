import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import it from './locales/it.json'

// Lightweight i18n — external JSON catalogs, zero deps. Add a language by dropping
// another locale file here and registering it in LOCALES.
const LOCALES = { it }
const DEFAULT_LOCALE = 'it'

const I18nContext = createContext(null)

// Resolve a dotted key path ('backup.reminder.ago') against a nested object.
function resolve(obj, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)
}

// Replace {param} placeholders.
function interpolate(str, params) {
  if (!params) return str
  return str.replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`))
}

function pickInitialLocale() {
  const nav = typeof navigator !== 'undefined' ? navigator.language?.slice(0, 2) : null
  return nav && LOCALES[nav] ? nav : DEFAULT_LOCALE
}

export function I18nProvider({ children, initialLocale }) {
  const [locale, setLocale] = useState(() => initialLocale || pickInitialLocale())

  const t = useCallback(
    (key, params) => {
      const dict = LOCALES[locale] || LOCALES[DEFAULT_LOCALE]
      const raw = resolve(dict, key)
      if (raw == null) {
        if (import.meta.env.DEV) console.warn(`[i18n] missing key: ${key}`)
        return key
      }
      return interpolate(raw, params)
    },
    [locale],
  )

  const value = useMemo(
    () => ({ t, locale, setLocale, locales: Object.keys(LOCALES) }),
    [t, locale],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within <I18nProvider>')
  return ctx
}

// Convenience hook for components that only need the translate function.
export function useT() {
  return useI18n().t
}
