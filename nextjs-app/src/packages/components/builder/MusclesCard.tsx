'use client'

import { useTranslations } from 'next-intl'
import type { CatalogInterface, ItemInterface } from '@/packages/types/WorkoutInterface'
import { BodyMap } from '@/packages/ui/BodyMap'
import { Card } from '@/packages/ui/Layout'

const setsOf = (item: ItemInterface) => item.set_list?.length ?? (typeof item.sets === 'number' ? item.sets : item.sets?.min) ?? 1

// Misma cuenta que hace la base al guardar un registro: series de los músculos principales.
export const MusclesCard = ({ items, catalog }: { items: ItemInterface[]; catalog: CatalogInterface }) => {
  const t = useTranslations('builder.muscles')
  const zones: Record<string, number> = {}
  for (const item of items) {
    const exercise = catalog.exercises.find((e) => e.id === item.exercise_id)
    const regions = new Set(exercise?.muscles.filter((m) => m.role === 'primary').map((m) => m.region))
    regions.forEach((zone) => { zones[zone] = (zones[zone] ?? 0) + setsOf(item) })
  }
  const list = Object.entries(zones).sort((a, b) => b[1] - a[1])
  if (!list.length) return <Card title={t('title')}><p className="text-mute">{t('empty')}</p></Card>
  return (
    <Card title={t('title')}>
      <BodyMap label={t('title')} levels={Object.fromEntries(list.map(([zone, sets]) => [zone, Math.ceil((sets / list[0][1]) * 3)]))} />
      <ul className="pt-3">{list.map(([zone, sets]) => <li key={zone} className="flex justify-between py-1"><span>{catalog.regions.find((r) => r.code === zone)?.name}</span><strong className="tabular-nums">{t('sets', { count: sets })}</strong></li>)}</ul>
    </Card>
  )
}
