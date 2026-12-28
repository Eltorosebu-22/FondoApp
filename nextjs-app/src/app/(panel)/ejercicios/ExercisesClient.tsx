'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useCatalogStore } from '@/packages/hooks/useStore/useCatalogStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { CatalogInterface, ExerciseInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Chips, SearchField, Switch } from '@/packages/ui/Field'
import { Badge, Card, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { matches } from '@/packages/utils/text'
import { ExerciseDialog } from './components/ExerciseDialog'
import { FormatsCard } from './components/FormatsCard'

const PAGE = 60

export const ExercisesClient = ({ initial }: { initial: CatalogInterface }) => {
  const t = useTranslations('exercises')
  const { hasPlan } = useSessionStore()
  const store = useCatalogStore(initial)
  const { catalog, isBusy, startCopyExercise, startArchiveExercise, startUseAfondo } = store
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [shown, setShown] = useState(PAGE)
  const [editing, setEditing] = useState<ExerciseInterface | 'new' | null>(null)
  const usable = catalog.exercises.filter((e) => e.mine || catalog.useAfondo)
  const list = usable.filter((e) => matches(e.name, query) && (filter === 'archived' ? e.archived && e.mine : !e.archived && (filter === 'all' || (filter === 'mine' ? e.mine : e.group === filter))))
  const zones = (e: ExerciseInterface) => [...new Set(e.muscles.filter((m) => m.role === 'primary').map((m) => catalog.regions.find((r) => r.code === m.region)?.name))].join(', ')
  const groups = catalog.groups.filter((g) => usable.some((e) => e.group === g.code && !e.archived))
  const create = hasPlan && <Button icon="plus" onClick={() => setEditing('new')}>{t('new')}</Button>
  return (
    <>
      <PageHeader title={t('title')} note={t('note')} actions={create} />
      <div className="flex flex-wrap items-center gap-4">
        <SearchField label={t('search')} value={query} onSearch={setQuery} />
        <Chips label={t('group')} value={filter} onPick={(value) => { setFilter(value); setShown(PAGE) }} options={[{ value: 'all', label: t('all') }, ...groups.map((g) => ({ value: g.code, label: g.name })), { value: 'mine', label: t('mine') }, ...(catalog.exercises.some((e) => e.archived && e.mine) ? [{ value: 'archived', label: t('archivedOnes') }] : [])]} />
      </div>
      {!list.length ? <EmptyState title={query || filter !== 'all' ? t('none') : t('empty')} text={query || filter !== 'all' ? undefined : t('emptyText')} /> : (
        <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {list.slice(0, shown).map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-card border border-surface p-4">
              <div className="min-w-0 flex-1 basis-40"><strong className="block break-words">{e.name}</strong><span className="text-mute">{[catalog.groups.find((g) => g.code === e.group)?.name, zones(e)].filter(Boolean).join(' · ')}</span></div>
              {e.videoUrl && <a href={e.videoUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center px-1 font-semibold text-primary underline underline-offset-4">{t('video')}<span className="sr-only"> {e.name}</span></a>}
              {!e.mine && <Badge>{t('byAfondo')}</Badge>}
              {hasPlan && (e.archived
                ? <Button small tone="outline" busy={isBusy('exercise')} onClick={() => startArchiveExercise(e)}>{t('restore')}</Button>
                : e.mine ? <Button small tone="quiet" onClick={() => setEditing(e)}>{t('edit')}</Button>
                  : <Button small tone="quiet" busy={isBusy(e.id)} onClick={() => startCopyExercise(e)}>{t('copy')}</Button>)}
            </li>
          ))}
        </ul>
      )}
      {list.length > shown && <Button tone="quiet" onClick={() => setShown(shown + PAGE)}>{t('more')}</Button>}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card title={t('library')}><Switch label={t('useAfondo')} hint={t('useAfondoHint')} checked={catalog.useAfondo} disabled={!hasPlan || isBusy('library')} onToggle={startUseAfondo} /></Card>
        <FormatsCard store={store} canEdit={hasPlan} />
      </div>
      {editing && <ExerciseDialog key={editing === 'new' ? 'new' : editing.id} exercise={editing === 'new' ? null : editing} catalog={catalog} isSaving={isBusy('exercise')} onClose={() => setEditing(null)} onSave={store.startSaveExercise} onArchive={startArchiveExercise} />}
    </>
  )
}
