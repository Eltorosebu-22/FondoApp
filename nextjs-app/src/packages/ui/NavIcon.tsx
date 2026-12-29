// Íconos propios: siempre una pieza de color, de la pirámide del logo (brand.md §6).
const ICONS = {
  home: ['M6.8 10.8H17.2L23 21H1Z', 'M12 2L16.2 9H7.8Z'],
  analysis: ['M2 13H7.2V22H2ZM9.4 9H14.6V22H9.4ZM16.8 12H22V22H16.8Z', 'M19.4 2.5L23 9.5H15.8Z'],
  athletes: ['M4.8 6.5a4.2 4.2 0 1 0 8.400 0 4.2 4.2 0 1 0-8.400 0ZM5.4 12.3H12.6L16.2 21H1.8Z', 'M14.8 8.2a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM15.3 12.9H20L23.2 21H18.7Z'],
  calendar: ['M2 5H22V9.200H2ZM2 10.8H22V22H2ZM4.8 12.6V19.6H19.2V12.600ZM6 2H9V4.500H6ZM15 2H18V4.500H15Z', 'M12 12.9L16 19H8Z'],
  appointments: ['M12 1.500a10.500 10.500 0 100 21 10.500 10.500 0 000-21ZM12 4.700a7.300 7.300 0 110 14.600 7.300 7.300 0 010-14.600Z', 'M10.600 6.500H13.400V11L17 14.200L15.100 16.200L10.600 12.300Z'],
  workouts: ['M5.200 9.700H18L16 14.500H3.200ZM5.200 16.200H14L12 21H3.200Z', 'M5.200 3.200H23L21 8H3.200Z'],
  exercises: ['M6.500 9.800H17.500L21.500 22H2.500ZM12 12.400L8 19.400H16ZM6.600 8.400L8.800 2H15.200L17.400 8.400H14.300L13.200 5H10.800L9.700 8.400Z', 'M12 14.200L14.400 18.400H9.600Z'],
  content: ['M3.500 1.500H15L20.500 7V22.500H3.500ZM6.300 13.500V15.700H17.700V13.500ZM6.300 17.300V19.500H14V17.300Z', 'M10 5L13.800 11.500H6.200Z'],
  profile: ['M12 1.500a10.500 10.500 0 100 21 10.500 10.500 0 000-21ZM12 4.600a7.400 7.400 0 110 14.800 7.400 7.400 0 010-14.800Z', 'M16.600 7.400L13.700 13.700L7.400 16.600L10.300 10.300Z'],
  notices: ['M7 3.500H17L20.800 17H3.200Z', 'M12 23L8 18.600H16Z'],
  settings: ['M7.700 1.500H16.300L22.500 7.700V16.300L16.300 22.500H7.700L1.500 16.300V7.700ZM9 4.700L4.700 9V15L9 19.300H15L19.300 15V9L15 4.700Z', 'M12 7.800L16.200 15.200H7.800Z'],
  running: ['M11 4H16L22.500 12L16 20H11L17.300 12Z', 'M2 4H7L13.300 12L7 20H2L8.300 12Z'],
  hybrid: ['M11.200 2.500V21H1Z', 'M12.800 2.500L23 21H12.800Z'],
  mobility: ['M1.500 13.500a10.500 10.500 0 0121 0H18a6 6 0 00-12 0Z', 'M12 11.500L17.500 21H6.500Z'],
  functional: ['M12 1L17 8.200H7ZM12 23L7 15.800H17Z', 'M1 12L8.200 7V17ZM23 12L15.800 17V7Z'],
} as const
export type NavIconName = keyof typeof ICONS

export const NavIcon = ({ name, accent = '#FFD21F', size = 22 }: { name: NavIconName; accent?: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
    <path fill="currentColor" fillRule="evenodd" d={ICONS[name][0]} />
    <path fill={accent} d={ICONS[name][1]} />
  </svg>
)

export const Logo = ({ onDark = false, compact = false }: { onDark?: boolean; compact?: boolean }) => (
  <span role="img" aria-label="Afondo" className="inline-flex items-center gap-px">
    <svg width={compact ? 30 : 18} height={compact ? 25 : 15} viewBox="0 0 112 92" aria-hidden="true">
      <path d="M56 0L74 30H38Z" fill={onDark ? '#FFD21F' : 'var(--primary)'} />
      <path d="M33.500 38H78.500L112 92H0Z" fill="currentColor" />
    </svg>
    {!compact && <span aria-hidden="true" className="wide text-[21px] leading-none">FONDO</span>}
  </span>
)
