'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { DISCIPLINES, type Discipline } from '@/packages/constants/disciplines'
import { useWorkoutsStore } from '@/packages/hooks/useStore/useWorkoutsStore'
import type { WorkoutsInterface } from '@/packages/store/slices/workouts.slice'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, SearchField, TextField } from '@/packages/ui/Field'
import { Badge, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { matches } from '@/packages/utils/text'

export const WorkoutsClient = ({ initial }: { initial: WorkoutsInterface }) => {
  const t = useTranslations('workouts')
  const common = useTranslations('common')
  const { data, isBusy, startCreate, startCopy, startDelete } = useWorkoutsStore(initial)
  const { workouts, exerciseNames, max, canCreate } = data
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [discipline, setDiscipline] = useState<Discipline>('strength')
  const alive = workouts.filter((w) => !w.deleted)
  const list = workouts.filter((w) => (filter === 'deleted' ? w.deleted : !w.deleted && (filter === 'all' || w.discipline === filter)) && matches(w.title, query))
  const isFull = max !== null && alive.length >= max
  const submit = (e: FormEvent) => { e.preventDefault(); void startCreate(title.trim(), discipline) }
  const create = canCreate && !isFull ? <Button icon="plus" onClick={() => setCreating(true)}>{t('new')}</Button> : <ButtonLink href="/plan">{common('plan.see')}</ButtonLink>
  return (
    <>
      <PageHeader title={t('title')} note={canCreate ? (max === null ? t('note') : t('limit', { used: alive.length, max })) : common('plan.needed')} actions={create} />
      {!workouts.length ? <EmptyState title={t('empty')} text={t('emptyText')} /> : (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <SearchField label={t('search')} value={query} onSearch={setQuery} />
            <Chips label={t('type')} value={filter} onPick={setFilter} options={[{ value: 'all', label: common('all') }, ...DISCIPLINES.filter((d) => alive.some((w) => w.discipline === d)).map((d) => ({ value: d as string, label: common(`disciplines.${d}`) })), ...(workouts.some((w) => w.deleted) ? [{ value: 'deleted', label: t('deletedOnes') }] : [])]} />
          </div>
          {filter === 'deleted' && <p className="text-mute">{t('deletedText')}</p>}
          <ul className="overflow-hidden rounded-card border border-surface">
            {list.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center gap-3 border-t border-surface px-5 py-3.5 first:border-t-0">
                <div className="min-w-0 flex-1 basis-60">
                  {w.deleted || !canCreate ? <strong>{w.title}</strong> : <Link href={`/rutinas/${w.id}`} className="font-bold underline-offset-4 hover:underline">{w.title}</Link>}
                  <p className="truncate text-mute">{w.isEmpty ? t('noExercises') : w.exerciseIds.map((id) => exerciseNames[id]).filter(Boolean).slice(0, 4).join(', ')}</p>
                </div>
                <Badge>{common(`disciplines.${w.discipline as Discipline}`)}</Badge>
                <span className="w-16 text-mute tabular-nums">{w.minutes && `${w.minutes} min`}</span>
                {canCreate && (w.deleted
                  ? <Button small tone="outline" busy={isBusy(w.id)} onClick={() => startDelete(w)}>{t('restore')}</Button>
                  : <div className="flex flex-wrap gap-2">
                    <ButtonLink small tone="quiet" href={`/rutinas/${w.id}`}>{t('edit')}</ButtonLink>
                    {!isFull && <Button small tone="quiet" busy={isBusy(w.id)} onClick={() => startCopy(w)}>{t('copy')}</Button>}
                    <Button small tone="quiet" busy={isBusy(w.id)} onClick={() => startDelete(w)}>{t('delete')}</Button>
                    {!w.isEmpty && <ButtonLink small tone="outline" href={`/calendario?rutina=${w.id}`}>{t('assign')}</ButtonLink>}
                  </div>)}
              </li>
            ))}
            {!list.length && <li className="p-10 text-center text-mute">{t('none')}</li>}
          </ul>
        </>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title={t('new')}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField label={t('name')} required maxLength={120} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div><p className="pb-1.5 text-[14px] leading-5 font-semibold">{t('type')}</p><Chips label={t('type')} value={discipline} onPick={setDiscipline} options={DISCIPLINES.map((d) => ({ value: d, label: common(`disciplines.${d}`) }))} /></div>
          <Button type="submit" busy={isBusy('create')}>{t('create')}</Button>
        </form>
      </Dialog>
    </>
  )
}
