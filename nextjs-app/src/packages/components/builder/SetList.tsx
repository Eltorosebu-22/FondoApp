'use client'

import { useTranslations } from 'next-intl'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { LoadUnit, SetInterface, SetKind } from '@/packages/types/WorkoutInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { SelectField } from '@/packages/ui/Field'
import { editRange } from '@/packages/utils/workout'
import { intRange } from '@/packages/utils/prescription'
import { editLoad, parseLoad, startLoad } from './LoadFields'
import { ParsedField } from './ParsedField'

const KINDS: SetKind[] = ['warmup', 'normal', 'top', 'backoff', 'failure']
const UNITS: LoadUnit[] = ['none', 'kg', 'pct_1rm', 'rpe']

export const SetList = ({ list, units, onList, onJoin }: { list: SetInterface[]; units: UnitsInterface; onList: (list: SetInterface[]) => void; onJoin: () => void }) => {
  const t = useTranslations('builder')
  const unit = list[0].load?.unit ?? 'none'
  const change = (at: number, part: Partial<SetInterface>) => onList(list.map((s, i) => (i === at ? (Object.fromEntries(Object.entries({ ...s, ...part }).filter(([, v]) => v !== undefined)) as unknown as SetInterface) : s)))
  const setUnit = (next: LoadUnit) => onList(list.map(({ kind, reps, rir }) => { const load = startLoad(next); return { kind, ...(reps !== undefined && { reps }), ...(rir !== undefined && { rir }), ...(load && { load }) } }))
  return (
    <>
      <p className="text-mute">{t('sets.text')}</p>
      <SelectField label={t('load.title')} value={unit} onChange={(e) => setUnit(e.target.value as LoadUnit)}>{[...UNITS, ...(UNITS.includes(unit) ? [] : [unit])].map((u) => <option key={u} value={u}>{u === 'kg' ? units.weight : t(`load.units.${u}`)}</option>)}</SelectField>
      <ol className="flex flex-col gap-3">
        {list.map((s, i) => (
          <li key={`${list.length}-${i}`} className="grid grid-cols-[1.4fr_1fr_1fr_44px] items-end gap-2 border-t border-surface pt-3">
            <SelectField label={t('sets.one', { number: i + 1 })} value={s.kind} onChange={(e) => change(i, { kind: e.target.value as SetKind })}>{KINDS.map((k) => <option key={k} value={k}>{t(`sets.kinds.${k}`)}</option>)}</SelectField>
            <ParsedField label={t('item.kinds.reps')} value={editRange(s.reps)} parse={(x) => intRange(x, 1, 1000)} onValue={(reps) => change(i, { reps })} />
            {s.load && unit !== 'none' && unit !== 'band' ? <ParsedField key={unit} label={t('load.amount')} value={editLoad(s.load, units.weight)} parse={(x) => parseLoad(unit, x, units.weight)} onValue={(value) => { if (value !== undefined && s.load) change(i, { load: { ...s.load, value } }) }} /> : <span />}
            <IconButton icon="trash" label={t('sets.remove', { number: i + 1 })} disabled={list.length === 1} onClick={() => onList(list.filter((_, x) => x !== i))} className="mb-1" />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2.5"><Button small tone="outline" icon="plus" disabled={list.length >= 30} onClick={() => onList([...list, list.at(-1)!])}>{t('sets.add')}</Button><Button small tone="quiet" onClick={onJoin}>{t('sets.join')}</Button></div>
    </>
  )
}
