import { useTranslations } from 'next-intl'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { WeekInterface, WeekWorkoutInterface } from '@/packages/types/WeekInterface'
import { Icon } from '@/packages/ui/Icon'
import { Badge } from '@/packages/ui/Layout'
import { daysFrom, weekdayName } from '@/packages/utils/dates'
import { blockLine } from '@/packages/utils/week'
import { blockText, durationText, itemText } from '@/packages/utils/workout'

type Weight = UnitsInterface['weight']

const State = ({ workout, isPast }: { workout: WeekWorkoutInterface; isPast: boolean }) => {
  const t = useTranslations('week')
  if (workout.status === 'completed') return <Badge tone="ok">{t('completed')}</Badge>
  if (isPast) return <Badge tone="warn">{t('missed')}</Badge>
  return workout.status === 'in_progress' ? <Badge tone="now">{t('doing')}</Badge> : null
}

// Cerrada, un renglón por bloque; con un clic, todo lo que pide.
const Workout = ({ workout, isPast, weight }: { workout: WeekWorkoutInterface; isPast: boolean; weight: Weight }) => {
  const t = useTranslations('week')
  return (
    <details className="group/w rounded-[20px] open:bg-soft">
      <summary className="flex cursor-pointer list-none gap-3 rounded-[20px] px-3 py-2 hover:bg-soft [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <strong className="break-words">{workout.title}</strong>
            {workout.minutes && <span className="text-mute">{t('minutes', { count: workout.minutes })}</span>}
            {workout.isCustom && <Badge>{t('custom')}</Badge>}
            <State workout={workout} isPast={isPast} />
          </span>
          <span className="block group-open/w:hidden">
            {workout.content.blocks.map((block) => {
              const { label, text, more } = blockLine(block, workout.names, t('unknown'))
              return <span key={block.key} className="block break-words"><span className="font-semibold">{label}:</span> <span className="text-mute">{text}{more > 0 && <>, <strong className="whitespace-nowrap text-link">{t('more', { count: more })}</strong></>}</span></span>
            })}
          </span>
        </span>
        <Icon name="right" size={18} className="mt-1 text-mute transition-transform group-open/w:rotate-90" />
      </summary>
      <div className="flex flex-col gap-4 px-3 pt-1 pb-3">
        {workout.content.blocks.map((block) => (
          <section key={block.key}>
            <h3 className="text-[16px] leading-6 font-bold">{block.name} <span className="font-normal text-mute">{blockText(block)}</span></h3>
            {block.notes && <p className="whitespace-pre-line text-mute">{block.notes}</p>}
            <ul>
              {block.items.map((item) => (
                <li key={item.key} className="border-t border-surface py-2 first:border-t-0">
                  <span className="flex flex-wrap justify-between gap-x-4"><strong className="break-words">{workout.names[item.exercise_id ?? ''] ?? t('unknown')}</strong><span>{itemText(item, weight) || t('noAmount')}</span></span>
                  {item.rest_ms ? <span className="block text-[14px] leading-5 text-mute">{t('rest', { time: durationText(item.rest_ms) })}</span> : null}
                  {item.superset_next && <span className="block text-[14px] leading-5 font-semibold text-link">{t('superset')}</span>}
                  {item.notes && <span className="block text-[14px] leading-5 whitespace-pre-line text-mute">{item.notes}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  )
}

export const WeekList = ({ week, weight }: { week: WeekInterface; weight: Weight }) => {
  const t = useTranslations('week')
  return (
    <ul className="overflow-hidden rounded-card border border-surface bg-bg">
      {daysFrom(week.from, 7).map((day) => {
        const workouts = week.workouts.filter((w) => w.date === day)
        const isToday = day === week.today
        return (
          <li key={day} className="flex gap-1 border-t border-surface px-3 py-2 first:border-t-0 sm:gap-3 sm:px-4">
            <span className="flex w-[68px] shrink-0 flex-col items-start pt-2">
              <span className={isToday ? '-ml-2 rounded-full bg-now px-2 font-bold whitespace-nowrap text-night' : 'font-semibold whitespace-nowrap'}>{weekdayName(day)} {Number(day.slice(8))}</span>
              {isToday && <span className="text-[14px] leading-5 text-mute">{t('today')}</span>}
            </span>
            <div className="min-w-0 flex-1">
              {workouts.map((w) => <Workout key={w.id} workout={w} isPast={day < week.today} weight={weight} />)}
              {!workouts.length && <p className="px-3 py-2 text-mute">{t('none')}</p>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
