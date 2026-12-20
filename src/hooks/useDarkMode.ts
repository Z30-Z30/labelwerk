import { useState, useEffect, useCallback } from 'react'

// 'light' = always light, 'dark' = always dark, 'system' = follow browser
export type DarkModePreference = 'light' | 'dark' | 'system'

const PREF_KEY = 'ptouch-dark-mode-pref'

function getSystemDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function resolvePreference(pref: DarkModePreference): boolean {
  if (pref === 'system') return getSystemDark()
  return pref === 'dark'
}

function loadPreference(): DarkModePreference {
  const stored = localStorage.getItem(PREF_KEY)
  if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  return 'light' // default: always light
}

export function useDarkMode() {
  const [preference, setPreference] = useState<DarkModePreference>(loadPreference)
  const [dark, setDark] = useState(() => resolvePreference(loadPreference()))

  // Apply dark class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  // Save preference
  useEffect(() => {
    localStorage.setItem(PREF_KEY, preference)
    setDark(resolvePreference(preference))
  }, [preference])

  // Listen for system theme changes when in 'system' mode
  useEffect(() => {
    if (preference !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e: MediaQueryListEvent) => setDark(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [preference])

  // Toggle cycles: light → dark → light (simple toggle for the header button)
  const toggle = useCallback(() => {
    setPreference(p => {
      if (p === 'system') return resolvePreference('system') ? 'light' : 'dark'
      return p === 'dark' ? 'light' : 'dark'
    })
  }, [])

  return { dark, preference, setPreference, toggle }
}
