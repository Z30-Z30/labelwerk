import { useState, useEffect, useCallback } from 'react'
import { t as translate, subscribeLocale, getLocale, setLocale, type Locale } from '../lib/i18n'

export function useTranslation() {
  const [, setTick] = useState(0)

  useEffect(() => {
    const unsubscribe = subscribeLocale(() => setTick(t => t + 1))
    return () => { unsubscribe() }
  }, [])

  const t = useCallback((key: string, params?: Record<string, string | number>) => {
    return translate(key, params)
  }, [])

  return { t, locale: getLocale(), setLocale }
}
