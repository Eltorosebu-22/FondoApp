import { useTranslations } from 'next-intl'
import { isPhase } from '@/packages/utils/program'

// Tonos de docs/brand.md. La que escribe el coach se invierte en modo oscuro para que se distinga.
const TONES = { base: 'bg-free text-night', build: 'bg-primary text-on-primary', peak: 'bg-now text-night', deload: 'bg-busy text-night' }
export const phaseTone = (phase: string) => (!phase ? 'bg-surface text-ink' : isPhase(phase) ? TONES[phase] : 'bg-ink text-bg')
export const usePhaseName = () => {
  const t = useTranslations('programs.phases')
  return (phase: string) => (isPhase(phase) ? t(phase) : phase || t('none'))
}

// Una franja por semana y sus fases en palabras. current: la semana en que va.
export const PhaseBar = ({ phases, current, text: own }: { phases: string[]; current?: number; text?: string }) => {
  const nameOf = usePhaseName()
  const t = useTranslations('programs')
  const text = own ?? (phases.some(Boolean) ? phases.filter((p, i) => p !== phases[i - 1]).map(nameOf).join(', ') : t('noPhases'))
  return (
    <div className="min-w-0">
      <div aria-hidden="true" className="flex gap-[3px]">{phases.map((p, i) => <span key={i} className={`h-2.5 min-w-0 flex-1 rounded-full ${phaseTone(p)} ${current === i + 1 ? 'outline-2 outline-offset-1 outline-ink' : ''}`} />)}</div>
      <p className="pt-1.5 text-[14px] leading-5 break-words text-mute">{text}</p>
    </div>
  )
}
