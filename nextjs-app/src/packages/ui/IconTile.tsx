import { NavIcon, type NavIconName } from './NavIcon'

const TONES = { plain: 'bg-surface', inPerson: 'bg-free text-night', video: 'bg-video text-night' }
// Icono de Afondo en su recuadro suave: dice de qué es cada fila o tarjeta.
export const IconTile = ({ name, tone = 'plain', size = 44, round }: { name: NavIconName; tone?: keyof typeof TONES; size?: 40 | 44 | 52; round?: boolean }) => (
  <span aria-hidden="true" style={{ width: size, height: size }} className={`flex shrink-0 items-center justify-center ${round ? 'rounded-full' : 'rounded-2xl'} ${TONES[tone]}`}>
    <NavIcon name={name} accent={tone === 'plain' ? 'var(--link)' : '#1B3FC4'} size={Math.round(size / 2) + 2} />
  </span>
)
