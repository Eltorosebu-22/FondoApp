export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]
const KEY = 'afondo-tema'
const DARK = '(prefers-color-scheme: dark)'
const CHANGED = 'afondo-tema'

// Va en el <head>: pone el tema antes de pintar para que la página no parpadee.
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

export const readTheme = (): Theme => {
  const set = document.documentElement.dataset.theme
  return set === 'light' || set === 'dark' ? set : 'auto'
}
export const readIsDark = (): boolean => { const theme = readTheme(); return theme === 'auto' ? matchMedia(DARK).matches : theme === 'dark' }
export const saveTheme = (theme: Theme) => {
  if (theme === 'auto') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  try { if (theme === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, theme) } catch { /* Sin permiso para guardar: vale hasta cerrar la página. */ }
  window.dispatchEvent(new Event(CHANGED))
}
export const onThemeChange = (change: () => void) => {
  const query = matchMedia(DARK)
  query.addEventListener('change', change)
  window.addEventListener(CHANGED, change)
  return () => { query.removeEventListener('change', change); window.removeEventListener(CHANGED, change) }
}
