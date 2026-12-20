const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

/** Show keyboard shortcuts the way the user's keyboard labels them: "Ctrl+Z" becomes "⌘Z" on a Mac. */
export function shortcut(text: string): string {
  return IS_MAC ? text.replace(/Ctrl\+Shift\+/g, '⇧⌘').replace(/Ctrl\+/g, '⌘') : text
}
