import { BODY } from './bodyMap.data'

const COLORS = ['#5F6CA8', '#F6B0A8', '#FF8A7C', '#FF4A38']

// levels: zona → 0 a 3. Siempre se acompaña de una lista con palabras (brand.md §4).
export const BodyMap = ({ levels, label }: { levels: Record<string, number>; label: string }) => (
  <div role="img" aria-label={label} className="flex justify-center gap-4 rounded-card bg-[#0E1638] p-5">
    {[BODY.front, BODY.back].map((view, i) => (
      <svg key={i} viewBox="-4 0 288 570" className="h-[222px] w-28" fill="none" strokeLinecap="round" aria-hidden="true">
        {Object.entries(view).map(([zone, d]) => {
          const level = levels[zone] ?? 0
          return <path key={zone} d={d} stroke={zone === 'outline' ? '#C3CCF2' : COLORS[level]} strokeWidth={zone === 'outline' ? 2.2 : level ? 3.6 : 2} />
        })}
      </svg>
    ))}
  </div>
)
