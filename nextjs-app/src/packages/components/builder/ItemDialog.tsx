'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { ReviewInterface } from '@/packages/types/AiDraftInterface'
import type { LastTimeInterface } from '@/packages/types/LastResultsInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { BlockInterface, CatalogInterface, ItemInterface, SetInterface } from '@/packages/types/WorkoutInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, SelectField, Switch, TextArea } from '@/packages/ui/Field'
import { Stepper } from '@/packages/ui/Stepper'
import { AMOUNTS, amountKind, amountText, intRange, parseAmount, type AmountKind } from '@/packages/utils/prescription'
import { durationText, editRange, itemText, loadText, mapRange, newKey, parseRange } from '@/packages/utils/workout'
import { LastTimes } from './LastTimes'
import { LoadFields } from './LoadFields'
import { ParsedField } from './ParsedField'
import { PaceField } from './PaceField'
import { ReviewList } from './ReviewList'
import { SetList } from './SetList'
import { TempoField } from './TempoField'
import { TechniqueFields } from './TechniqueFields'

type Props = {
  item: ItemInterface; block: BlockInterface; catalog: CatalogInterface; units: UnitsInterface; review?: ReviewInterface[]
  athlete: { name: string; times?: LastTimeInterface[]; max?: number | null } | null // de quién se ven los datos
  onClose: () => void; onItem: (item: ItemInterface) => void; onPlace: (item: ItemInterface, blockKey: string, before: string | null) => void; onRemove: () => void
}

export const ItemDialog = ({ item, block, catalog, units, review, athlete, onClose, onItem, onPlace, onRemove }: Props) => {
  const t = useTranslations('builder.item')
  const root = useTranslations('builder')
  const [tab, setTab] = useState<'basic' | 'more'>('basic')
  const [used, setUsed] = useState(0) // al usar un dato, el campo de la carga se vuelve a llenar
  const kind = amountKind(item)
  const at = block.items.findIndex((i) => i.key === item.key)
  const exercise = catalog.exercises.find((e) => e.id === item.exercise_id)
  // undefined = quitar la llave: la base no acepta null.
  const set = (part: Partial<ItemInterface>) => onItem(Object.fromEntries(Object.entries({ ...item, ...part }).filter(([, v]) => v !== undefined)) as unknown as ItemInterface)
  const setKind = (next: AmountKind) => set({ reps: undefined, duration_ms: undefined, distance_m: undefined, calories: undefined, ...AMOUNTS[next].start })
  const sets = typeof item.sets === 'number' ? item.sets : item.sets?.max ?? 1
  const split = () => {
    const one: SetInterface = { kind: 'normal', ...(typeof item.reps === 'string' || item.reps === undefined ? { reps: 10 } : { reps: item.reps }), ...(item.load ? { load: item.load } : {}) }
    set({ sets: undefined, reps: undefined, load: undefined, set_list: Array.from({ length: sets }, () => one) })
  }
  const join = () => { const [first] = item.set_list!; set({ set_list: undefined, sets: item.set_list!.length, reps: first.reps, load: first.load }) }
  const isCardio = kind === 'time' || kind === 'distance'
  const hasPace = item.type === 'cardio' || kind === 'distance' || item.pace_ms_per_km !== undefined || item.pace_effort !== undefined

  return (
    <Dialog open side onClose={onClose} title={exercise?.name ?? root('unknown')} note={itemText(item, units.weight)} footer={<Button className="w-full" onClick={onClose}>{root('done')}</Button>}>
      <ReviewList list={review} />
      {athlete && tab === 'basic' && <LastTimes name={athlete.name} times={athlete.times} units={units} onUse={item.set_list ? undefined : (load) => { set({ load }); setUsed(used + 1) }} />}
      <Chips label={t('sections')} value={tab} onPick={setTab} options={[{ value: 'basic', label: t('basic') }, { value: 'more', label: t('more') }]} />
      {tab === 'basic' ? (
        item.set_list ? <SetList list={item.set_list} units={units} onList={(set_list) => set({ set_list })} onJoin={join} /> : (
          <>
            <Stepper label={t('sets')} value={sets} min={1} max={100} onStep={(n) => set({ sets: n })} />
            <div><p className="pb-1.5 text-[14px] leading-5 font-semibold">{t('measure')}</p><Chips label={t('measure')} value={kind} onPick={setKind} options={(Object.keys(AMOUNTS) as AmountKind[]).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} /></div>
            <ParsedField key={kind} label={t(`kinds.${kind}`)} hint={t(`hints.${kind}`)} value={amountText(item)} parse={(text) => parseAmount(kind, text)} onValue={(value) => set({ [AMOUNTS[kind].field]: value })} />
            {hasPace && <PaceField item={item} distance={units.distance} onPace={set} />}
            <LoadFields key={used} load={item.load} units={units} onLoad={(load) => set({ load })} />
            {athlete && item.load?.unit === 'pct_1rm' && item.load.value !== undefined && athlete.max !== undefined && <p className="text-[14px] leading-5 font-semibold text-link">{athlete.max === null ? root('last.noMax', { name: athlete.name }) : root('last.max', { name: athlete.name, load: loadText({ unit: 'kg', value: mapRange(item.load.value, (n) => (athlete.max! * n) / 100) }, units.weight) })}</p>}
            {kind === 'reps' && <Button tone="outline" onClick={split}>{t('split')}</Button>}
          </>
        )
      ) : (
        <>
          <TechniqueFields value={item.technique} onTechnique={(technique) => set({ technique })} />
          <ParsedField label={t('rir')} hint={t('rirHint')} value={editRange(item.rir)} parse={(x) => intRange(x, 0, 10)} onValue={(rir) => set({ rir })} />
          <TempoField value={item.tempo} onTempo={(tempo) => set({ tempo })} />
          {isCardio && <ParsedField label={t('zone')} hint={t('zoneHint')} value={editRange(item.hr_zone)} parse={(x) => intRange(x, 1, 5)} onValue={(hr_zone) => set({ hr_zone })} />}
          <ParsedField label={t('rpe')} hint={t('rpeHint')} value={editRange(item.rpe)} parse={(x) => { const r = parseRange(x); const all = r === null ? [] : typeof r === 'number' ? [r] : [r.min, r.max]; return all.length && all.every((n) => n >= 1 && n <= 10 && Number.isInteger(n * 2)) ? r : null }} onValue={(rpe) => set({ rpe })} />
          <Switch label={t('unilateral')} hint={t('unilateralHint')} checked={Boolean(item.unilateral)} onToggle={(on) => set({ unilateral: on || undefined })} />
          {at < block.items.length - 1 && <Switch label={t('superset')} hint={t('supersetHint')} checked={Boolean(item.superset_next)} onToggle={(on) => set({ superset_next: on || undefined })} />}
          <SelectField label={t('alternative')} value={item.alternative_exercise_id ?? ''} onChange={(e) => set({ alternative_exercise_id: e.target.value || undefined })}><option value="">{t('noAlternative')}</option>{catalog.exercises.filter((e) => e.id !== item.exercise_id && (!e.archived || e.id === item.alternative_exercise_id)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</SelectField>
        </>
      )}
      <Stepper label={t('rest')} value={item.rest_ms ?? 0} max={900_000} step={15_000} text={item.rest_ms ? durationText(item.rest_ms) : t('noRest')} onStep={(ms) => set({ rest_ms: ms || undefined })} />
      <TextArea label={t('notes')} rows={2} maxLength={500} defaultValue={item.notes} onBlur={(e) => { const notes = e.target.value.trim() || undefined; if (notes !== item.notes) set({ notes }) }} />
      <div className="flex flex-wrap items-center gap-1.5 border-t border-surface pt-3">
        <IconButton icon="up" label={t('up')} disabled={at <= 0} onClick={() => onPlace(item, block.key, block.items[at - 1].key)} />
        <IconButton icon="down" label={t('down')} disabled={at === block.items.length - 1} onClick={() => onPlace(item, block.key, block.items[at + 2]?.key ?? null)} />
        <Button small tone="quiet" icon="copy" onClick={() => onPlace({ ...item, key: newKey() }, block.key, block.items[at + 1]?.key ?? null)}>{t('copy')}</Button>
        <Button small tone="danger" icon="trash" onClick={onRemove}>{t('remove')}</Button>
      </div>
    </Dialog>
  )
}
