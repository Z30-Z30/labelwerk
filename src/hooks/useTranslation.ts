import { useSyncExternalStore } from 'react'
import { t, subscribeLocale, getLocale, setLocale } from '../lib/i18n'

export function useTranslation() {
  // Re-render the component whenever the locale changes
  const locale = useSyncExternalStore(subscribeLocale, getLocale)
  return { t, locale, setLocale }
}
