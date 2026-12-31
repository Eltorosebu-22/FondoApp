import { Svg, Path } from 'react-native-svg'
import { useTheme } from './theme'

// Acciones simples: línea gruesa, sin puntas redondas (brand.md §6).
const PATHS = {
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', search: 'M17.3 10.5a6.8 6.8 0 1 1-13.6 0 6.8 6.8 0 0 1 13.6 0ZM15.5 15.5l6 6',
  right: 'M8.5 4.5 16 12l-7.500 7.500', left: 'M15.5 4 7.500 12l8 8', down: 'M4.5 8.500 12 16l7.500-7.500', up: 'M4.5 15.500 12 8l7.500 7.500',
  close: 'M5 5l14 14M19 5 5 19', check: 'M4 12.500 9.500 18 20 6.500', menu: 'M3 6h18M3 12h18M3 18h18', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  copy: 'M9 9h11v12H9zM15 9V3H4v12h5', edit: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', undo: 'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3', drag: 'M8 3.3v3.4M8 10.3v3.4M8 17.3v3.4M16 3.3v3.4M16 10.3v3.4M16 17.3v3.4',
  info: 'M12 3v3.500M12 10v11', alert: 'M12 3v11M12 17.500v3.500',
  link: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', star: 'M12 3l2.700 5.800 6.300.700-4.700 4.200 1.300 6.300L12 16.800 6.400 20l1.300-6.300L3 9.500l6.300-.700z', repeat: 'M4 11V7h14M15 3l4 4-4 4M20 13v4H6M9 21l-4-4 4-4', play: 'M7 4v16l13-8z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
} as const
export type IconName = keyof typeof PATHS

export const Icon = ({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) => {
  const { colors } = useTheme()
  const ink = color ?? colors.ink
  // 'play' va lleno, como en el diseño.
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d={PATHS[name]} stroke={ink} fill={name === 'play' ? ink : 'none'} strokeWidth={name === 'play' ? 0 : 2.8} /></Svg>
}
