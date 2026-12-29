// La pirámide del logo en tres escalones: el plan se lee por cuántos llena, de abajo hacia arriba.
const STEPS = ['M22 62H90L112 92H0Z', 'M37 32H75L87 55H25Z', 'M56 0L72 25H40Z']
export const PlanPyramid = ({ level, onNight = false, size = 48 }: { level: number; onNight?: boolean; size?: number }) => (
  <svg width={size} height={(size * 92) / 112} viewBox="0 0 112 92" aria-hidden="true" className="shrink-0">
    {STEPS.map((step, i) => (
      <path key={step} d={step} fill={i >= level ? 'currentColor' : i === level - 1 ? (onNight ? '#FFD21F' : 'var(--link)') : 'currentColor'} opacity={i >= level ? 0.16 : 1} />
    ))}
  </svg>
)
