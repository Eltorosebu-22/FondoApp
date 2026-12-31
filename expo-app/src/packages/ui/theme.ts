import { useColorScheme } from 'react-native'

// Los mismos colores que el panel (docs/brand.md §4). El azul, el amarillo y la tinta no cambian en oscuro.
const FIXED = { primary: '#1b3fc4', primaryDown: '#112a87', white: '#ffffff', now: '#ffd21f', nowDown: '#ddb000', night: '#0e1638', nightDown: '#1d2750' }
const light = {
  ...FIXED, link: '#1b3fc4', note: '#fff6d1', bg: '#ffffff', surface: '#e1e7fa', surfaceDown: '#c3cff3', soft: '#f4f6fd', ink: '#0e1638', mute: '#56607f',
  edge: '#7480a5', line: '#e1e7fa', okInk: '#0a5c3b', ok: '#ddf3e7', err: '#f9ddf0', errInk: '#8a1460', bar: '#ffffff', off: '#e3e5eb', offInk: '#5b6170',
}
const dark: typeof light = {
  ...FIXED, link: '#93a9ff', note: '#3b3414', bg: '#0b1126', surface: '#222c57', surfaceDown: '#354279', soft: '#18203f', ink: '#f2f4fd', mute: '#a9b3d3',
  edge: '#7784b0', line: '#222c57', okInk: '#a6e8c8', ok: '#0f3d2c', err: '#4b1239', errInk: '#ffb8e3', bar: '#18203f', off: '#262c42', offInk: '#a3a9bd',
}
export type Colors = typeof light
export const useTheme = () => {
  const isDark = useColorScheme() === 'dark'
  return { isDark, colors: isDark ? dark : light }
}
// Cada peso es un archivo: Android no lee el eje de ancho de una fuente variable.
export const FONTS = { regular: 'Archivo-Regular', semi: 'Archivo-SemiBold', bold: 'Archivo-Bold', wide: 'Archivo-Wide' } as const
export const GUTTER = 20
