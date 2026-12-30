'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ImportDialog } from '@/packages/components/importing/ImportDialog'
import { useCatalogStore } from '@/packages/hooks/useStore/useCatalogStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { CatalogInterface, ExerciseInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Chips, SearchField, Switch } from '@/packages/ui/Field'
import { Card, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { Icon } from '@/packages/ui/Icon'
import { exerciseTemplate } from '@/packages/utils/exporting'
import { readExercises } from '@/packages/utils/importing'
import { matches } from '@/packages/utils/text'
import { ExerciseDialog } from '@/packages/components/ExerciseDialog'
import { FormatsCard } from './components/FormatsCard'

const PAGE = 60

export const ExercisesClient = ({ initial }: { initial: CatalogInterface }) => {
  const t = useTranslations('exercises')
  const importing = useTranslations('importing')
  const { hasPlan } = useSessionStore()
  const store = useCatalogStore(initial)
  const { catalog, isBusy, startCopyExercise, startArchiveExercise, startUseAfondo } = store
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [shown, setShown] = useState(PAGE)
  const [editing, setEditing] = useState<ExerciseInterface | 'new' | null>(null)
  const [isImporting, setIsImporting] = useState(false)
  const usable = catalog.exercises.filter((e) => e.mine || catalog.useAfondo)
  const list = usable.filter((e) => matches(e.name, query) && (filter === 'archived' ? e.archived && e.mine : !e.archived && (filter === 'all' || (filter === 'mine' ? e.mine : e.group === filter))))
  const groups = catalog.groups.filter((g) => usable.some((e) => e.group === g.code && !e.archived))
  const create = hasPlan && <><Button tone="outline" onClick={() => setIsImporting(true)}>{importing('open')}</Button><Button icon="plus" onClick={() => setEditing('new')}>{t('new')}</Button></>
  return (
    <>
      <PageHeader title={t('title')} note={t('note')} actions={create} />
      <div className="flex flex-wrap items-center gap-4">
        <SearchField label={t('search')} value={query} onSearch={setQuery} />
        <Chips label={t('group')} value={filter} onPick={(value) => { setFilter(value); setShown(PAGE) }} options={[{ value: 'all', label: t('all') }, ...groups.map((g) => ({ value: g.code, label: g.name })), { value: 'mine', label: t('mine') }, ...(catalog.exercises.some((e) => e.archived && e.mine) ? [{ value: 'archived', label: t('archivedOnes') }] : [])]} />
      </div>
      {!list.length ? <EmptyState title={query || filter !== 'all' ? t('none') : t('empty')} text={query || filter !== 'all' ? undefined : t('emptyText')} /> : (
        <ul className="grid gap-x-7 lg:grid-cols-2">
          {list.slice(0, shown).map((e) => (
            <li key={e.id} className="flex min-h-[58px] items-center gap-3 border-b border-surface py-1.5">
              <strong className="min-w-0 flex-1 break-words">{e.name}</strong>
              <span className="text-mute max-sm:hidden">{catalog.groups.find((g) => g.code === e.group)?.name}</span>
              <span className="flex w-[92px] shrink-0 justify-end">{e.videoUrl && <a href={e.videoUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center"><span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[14px] leading-5 font-semibold hover:bg-surface-over active:bg-surface-down"><Icon name="play" size={14} />{t('video')}<span className="sr-only"> {e.name}</span></span></a>}</span>
              {hasPlan && <span className="flex w-[76px] shrink-0 justify-end">{e.archived
                ? <Button small tone="text" busy={isBusy('exercise')} onClick={() => startArchiveExercise(e)}>{t('restore')}</Button>
                : e.mine ? <Button small tone="text" onClick={() => setEditing(e)}>{t('edit')}</Button>
                  : <Button small tone="text" title={t('copyText')} busy={isBusy(e.id)} onClick={() => startCopyExercise(e)}>{t('copy')}</Button>}</span>}
            </li>
          ))}
        </ul>
      )}
      {list.length > shown && <Button tone="quiet" onClick={() => setShown(shown + PAGE)}>{t('more')}</Button>}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card title={t('library')}><Switch label={t('useAfondo')} hint={t('useAfondoHint')} checked={catalog.useAfondo} disabled={!hasPlan} busy={isBusy('library')} onToggle={startUseAfondo} /></Card>
        <FormatsCard store={store} canEdit={hasPlan} />
      </div>
      {isImporting && <ImportDialog
        kind="exercises" sheet="Ejercicios" onClose={() => setIsImporting(false)} template={async () => exerciseTemplate(catalog)} read={async (table) => readExercises(table, catalog)} save={store.startImportExercises}
        nameOf={(e) => e.name} detailOf={(e) => [catalog.groups.find((g) => g.code === e.group)?.name, ...e.equipment].filter(Boolean).join(', ')}
      />}
      {editing && <ExerciseDialog key={editing === 'new' ? 'new' : editing.id} exercise={editing === 'new' ? null : editing} catalog={catalog} isSaving={isBusy('exercise')} onClose={() => setEditing(null)} onSave={store.startSaveExercise} onArchive={startArchiveExercise} />}
    </>
  )
}
