'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { useProgressStore } from '@/packages/hooks/useStore/useProgressStore'
import type { ProgressInterface } from '@/packages/types/ProgressInterface'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import { BodyMap } from '@/packages/ui/BodyMap'
import { Button } from '@/packages/ui/Button'
import { Chips, SelectField, TextField } from '@/packages/ui/Field'
import { Card } from '@/packages/ui/Layout'
import { monthYear } from '@/packages/utils/dates'
import { toGrams, weightText } from '@/packages/utils/workout'
import { MaxChart } from './MaxChart'

export const ProgressClient = ({ initial, units }: { initial: ProgressInterface; units: UnitsInterface }) => {
  const t = useTranslations('athlete.progress')
  const zoneName = useTranslations('athlete.results.zones')
  const { progress, isSaving, startRecordMax } = useProgressStore(initial)
  const { maxes, zones, exercises, canEdit } = progress
  const lifts = [...new Map(maxes.map((m) => [m.exerciseId, m.name]))]
  const [picked, setPicked] = useState(lifts[0]?.[0] ?? exercises[0]?.id ?? '')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const history = maxes.filter((m) => m.exerciseId === picked).reverse()
  const [first, last] = [history[0], history.at(-1)]
  const worked = Object.entries(zones).sort((a, b) => b[1] - a[1])
  const top = worked[0]?.[1] ?? 1

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const grams = toGrams(Number(text.replace(',', '.')), units.weight)
    if (!(grams >= 1000 && grams <= 1_000_000)) return setError(t('invalid'))
    setError('')
    if (await startRecordMax(picked, grams)) setText('')
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
      <Card title={t('max')} note={t('maxText')}>
        {lifts.length > 0 && <Chips label={t('exercise')} value={picked} onPick={setPicked} options={lifts.map(([value, label]) => ({ value, label }))} />}
        {last ? (
          <><p className="wide pt-4 text-[34px] leading-10">{weightText(last.grams, units.weight)}</p>
            {first && first !== last && <p className="text-mute">{t('gain', { gain: `${last.grams >= first.grams ? '+' : '−'}${weightText(Math.abs(last.grams - first.grams), units.weight)}`, date: monthYear(first.day) })}</p>}
            <MaxChart points={history} unit={units.weight} /></>
        ) : <p className="py-4 text-mute">{t('empty')}</p>}
        {canEdit && exercises.length > 0 && (
          <form onSubmit={submit} className="grid items-end gap-3 border-t border-surface pt-4 sm:grid-cols-[1fr_1fr_auto]">
            <SelectField label={t('exercise')} value={picked} onChange={(e) => setPicked(e.target.value)}>{[...new Map([...lifts, ...exercises.map((x) => [x.id, x.name] as [string, string])])].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</SelectField>
            <TextField label={t('new', { unit: units.weight })} inputMode="decimal" value={text} error={error} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" busy={isSaving}>{t('save')}</Button>
          </form>
        )}
      </Card>
      <Card title={t('worked')} note={t('workedText')}>
        {worked.length ? <><BodyMap label={t('worked')} levels={Object.fromEntries(worked.map(([zone, sets]) => [zone, Math.ceil((sets / top) * 3)]))} /><ul className="pt-3">{worked.map(([zone, sets]) => <li key={zone} className="flex justify-between py-1"><span>{zoneName(zone as 'chest')}</span><strong className="tabular-nums">{t('sets', { count: sets })}</strong></li>)}</ul></> : <p className="text-mute">{t('noWork')}</p>}
      </Card>
    </div>
  )
}
