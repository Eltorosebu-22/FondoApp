'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { ImportDialog } from '@/packages/components/importing/ImportDialog'
import { RoutineTabs } from '@/packages/components/programs/RoutineTabs'
import { DisciplinesDialog } from '@/packages/components/DisciplinesDialog'
import { disciplineIcon } from '@/packages/constants/disciplines'
import { useWorkoutsStore } from '@/packages/hooks/useStore/useWorkoutsStore'
import type { WorkoutsInterface } from '@/packages/store/slices/workouts.slice'
import { Button, ButtonLink, IconButton } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, SearchField, TextField } from '@/packages/ui/Field'
import { IconTile } from '@/packages/ui/IconTile'
import { Badge, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { NavIcon } from '@/packages/ui/NavIcon'
import { workoutTemplate } from '@/packages/utils/exporting'
import { readWorkouts } from '@/packages/utils/importing'
import { matches } from '@/packages/utils/text'

const GRID = 'lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_120px_70px_300px] lg:gap-4'

export const WorkoutsClient = ({ initial }: { initial: WorkoutsInterface }) => {
  const t = useTranslations('workouts')
  const common = useTranslations('common')
  const importing = useTranslations('importing')
  const { data, isBusy, startCreate, startImport, startReadCatalog, startCopy, startDelete } = useWorkoutsStore(initial)
  const { workouts, disciplines, exerciseNames, max, canCreate } = data
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [creating, setCreating] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [title, setTitle] = useState('')
  const [discipline, setDiscipline] = useState('')
  const [choosing, setChoosing] = useState(false)
  const typeName = new Map(disciplines.map((d) => [d.code, d.name]))
  const shown = disciplines.filter((d) => d.inUse)
  const type = shown.some((d) => d.code === discipline) ? discipline : shown[0]?.code ?? 'strength'
  const alive = workouts.filter((w) => !w.deleted)
  const list = workouts.filter((w) => (filter === 'deleted' ? w.deleted : !w.deleted && (filter === 'all' || w.discipline === filter)) && matches(w.title, query))
  const isFull = max !== null && alive.length >= max
  const submit = (e: FormEvent) => { e.preventDefault(); void startCreate(title.trim(), type) }
  const create = canCreate && !isFull ? <><Button tone="outline" onClick={() => setIsImporting(true)}>{importing('open')}</Button><ButtonLink tone="outline" href="/rutinas/ia"><NavIcon name="ai" accent="var(--link)" />{t('withAi')}</ButtonLink><Button icon="plus" onClick={() => setCreating(true)}>{t('new')}</Button></> : <ButtonLink href="/plan">{common('plan.see')}</ButtonLink>
  return (
    <>
      <PageHeader title={t('title')} note={canCreate ? (max === null ? t('note') : t('limit', { used: alive.length, max })) : common('plan.needed')} actions={create} />
      <RoutineTabs />
      <p className="max-w-[80ch] text-mute">{t.rich('templates', { link: (text) => <Link href="/atletas" className="font-semibold text-link underline underline-offset-4">{text}</Link> })}</p>
      {!workouts.length ? <EmptyState title={t('empty')} text={t('emptyText')} /> : (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <SearchField label={t('search')} value={query} onSearch={setQuery} />
            <Chips label={t('type')} value={filter} onPick={setFilter} options={[{ value: 'all', label: t('all') }, ...disciplines.filter((d) => alive.some((w) => w.discipline === d.code)).map((d) => ({ value: d.code, label: d.name })), ...(workouts.some((w) => w.deleted) ? [{ value: 'deleted', label: t('deletedOnes') }] : [])]} />
          </div>
          {filter === 'deleted' && <p className="text-mute">{t('deletedText')}</p>}
          <section className="overflow-hidden rounded-card border border-surface bg-bg">
            <div aria-hidden="true" className={`hidden bg-soft px-6 py-3 font-semibold text-mute ${GRID}`}><span className="pl-[68px]">{t('workout')}</span><span>{t('main')}</span><span>{t('type')}</span><span>{t('takes')}</span></div>
            <ul>
            {list.map((w) => (
              <li key={w.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-surface px-5 py-3 first:border-t-0 sm:px-6 ${GRID}`}>
                <div className="flex w-full min-w-0 items-center gap-4 lg:w-auto"><IconTile name={disciplineIcon(w.discipline)} size={52} />{w.deleted || !canCreate ? <strong className="min-w-0 break-words">{w.title}</strong> : <Link href={`/rutinas/${w.id}`} className="min-w-0 font-bold break-words underline-offset-4 hover:underline">{w.title}</Link>}{w.hasDraft && !w.deleted && <Badge>{t('draft')}</Badge>}</div>
                <p className="w-full truncate text-mute lg:w-auto">{w.isEmpty ? t('noExercises') : w.exerciseIds.map((id) => exerciseNames[id]).filter(Boolean).slice(0, 4).join(', ')}</p>
                <span className="min-w-0 break-words">{typeName.get(w.discipline)}</span>
                <span className="tabular-nums">{w.minutes && `${w.minutes} min`}</span>
                {canCreate && (w.deleted
                  ? <div className="ml-auto"><Button small tone="outline" busy={isBusy(w.id)} onClick={() => startDelete(w)}>{t('restore')}</Button></div>
                  : <div className="ml-auto flex items-center">
                    <ButtonLink small tone="text" href={`/rutinas/${w.id}`}>{t('edit')}</ButtonLink>
                    {!isFull && <Button small tone="text" busy={isBusy(w.id)} onClick={() => startCopy(w)}>{t('copy')}</Button>}
                    {!w.isEmpty && <ButtonLink small tone="text" href={`/calendario?rutina=${w.id}`}>{t('assign')}</ButtonLink>}
                    <IconButton icon="trash" label={t('deleteOne', { name: w.title })} disabled={isBusy(w.id)} onClick={() => startDelete(w)} />
                  </div>)}
              </li>
            ))}
            {!list.length && <li className="p-10 text-center text-mute">{t('none')}</li>}
            </ul>
          </section>
        </>
      )}
      {isImporting && <ImportDialog
        kind="workouts" sheet="Rutinas" onClose={() => setIsImporting(false)} save={startImport} nameOf={(w) => w.title}
        template={async () => { const found = await startReadCatalog(); return found && workoutTemplate(found.catalog) }}
        read={async (table) => { const found = await startReadCatalog(); if (!found) throw new Error('read'); return readWorkouts(table, found.catalog, alive.map((w) => w.title), found.unit) }}
        detailOf={(w) => `${typeName.get(w.discipline) ?? ''}, ${importing('workouts.size', { blocks: w.content.blocks.length, items: w.content.blocks.reduce((n, b) => n + b.items.length, 0) })}`}
      />}
      <Dialog open={creating} onClose={() => setCreating(false)} title={t('new')}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField label={t('name')} required maxLength={120} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div><p className="pb-1.5 text-[14px] leading-5 font-semibold">{t('type')}</p><Chips label={t('type')} value={type} onPick={setDiscipline} options={shown.map((d) => ({ value: d.code, label: d.name }))} /><div className="pt-1"><Button small tone="text" onClick={() => setChoosing(true)}>{t('types.open')}</Button></div></div>
          <Button type="submit" busy={isBusy('create')}>{t('create')}</Button>
        </form>
      </Dialog>
      <DisciplinesDialog open={choosing} types={disciplines} onClose={() => setChoosing(false)} onCreated={(code) => { setDiscipline(code); setChoosing(false) }} />
    </>
  )
}
