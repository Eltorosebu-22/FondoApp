'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useBuilderStore } from '@/packages/hooks/useStore/useBuilderStore'
import { useLastResultsStore } from '@/packages/hooks/useStore/useLastResultsStore'
import { useProgramReturn } from '@/packages/hooks/useStore/useProgramReturn'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { BuilderInterface, CatalogInterface, ExerciseInterface, ItemInterface } from '@/packages/types/WorkoutInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { Crumbs } from '@/packages/ui/Crumbs'
import { Dialog } from '@/packages/ui/Dialog'
import { Card, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { Note } from '@/packages/ui/Note'
import { shortDay } from '@/packages/utils/dates'
import { lastText } from '@/packages/utils/lastResults'
import { firstName } from '@/packages/utils/text'
import { allItems, isUnresolved, newKey } from '@/packages/utils/workout'
import { AddBlock } from './AddBlock'
import { AiDialog } from './AiDialog'
import { BlockCard } from './BlockCard'
import { DetailsCard } from './DetailsCard'
import { DraftStatus } from './DraftStatus'
import { ItemDialog } from './ItemDialog'
import { Library } from './Library'
import { ResolveDialog } from './ResolveDialog'
import { MusclesCard } from './MusclesCard'
import { VersionsDialog } from './VersionsDialog'

type Props = { initial: BuilderInterface; catalog: CatalogInterface; units: UnitsInterface; timezone: string; athletes: { id: string; name: string }[] }

const itemFor = (exercise: ExerciseInterface): ItemInterface => exercise.group === 'cardio'
  ? { key: newKey(), type: 'cardio', exercise_id: exercise.id, duration_ms: 300_000 }
  : { key: newKey(), type: 'exercise', exercise_id: exercise.id, sets: 3, reps: 10, rest_ms: 90_000 }

const PANELS = ['details', 'library', 'muscles'] as const

export const BuilderClient = ({ initial, catalog, units, timezone, athletes }: Props) => {
  const t = useTranslations('builder')
  const programs = useTranslations('programs')
  const router = useRouter()
  const { hasPlan } = useSessionStore()
  const store = useBuilderStore(initial, hasPlan)
  const { builder, draft, isDirty, isSaving, canUndo, placeItem, startSave, undo, ai, unresolved, sync, isBusy } = store
  const blocks = draft.content.blocks
  const last = useLastResultsStore(builder, timezone)
  const seen = builder.athlete ?? athletes.find((a) => a.id === last.athleteId)
  const lastOf = (exerciseId?: string) => {
    const times = last.timesOf(exerciseId)
    if (!seen || !times) return ''
    const [latest] = times
    if (!latest) return t('last.never')
    const day = shortDay(latest.day).toLowerCase()
    return latest.sets.length ? t('last.line', { text: lastText(latest.sets, units), day }) : t('last.lineNoSets', { day })
  }
  const [active, setActive] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [history, setHistory] = useState(false)
  const [writing, setWriting] = useState(false)
  const [panel, setPanel] = useState<(typeof PANELS)[number]>('library')
  const target = blocks.find((b) => b.key === active) ?? blocks.at(-1)
  const names = new Map(catalog.exercises.map((e) => [e.id, e.name]))
  const items = allItems(draft.content)
  const current = items.find((i) => i.key === editing)
  const forAthlete = builder.athlete
  const inProgram = builder.program
  const isCopy = builder.mode !== 'workout'
  const { place, startReturn, isReturning } = useProgramReturn(builder.id)
  const isPlacing = !isCopy && place !== null
  const dayName = (n: number) => programs(`days.${n as 1}`)
  const addTo = (blockKey: string, exercise: ExerciseInterface) => placeItem(itemFor(exercise), blockKey, null)
  const drop = (data: string, blockKey: string, before: string | null) => {
    const [kind, id] = data.split(':')
    const exercise = kind === 'ejercicio' && catalog.exercises.find((e) => e.id === id)
    const item = exercise ? itemFor(exercise) : kind === 'puesto' && items.find((i) => i.key === id)
    if (item) placeItem(item, blockKey, before)
  }
  const canSave = hasPlan && !unresolved.length
  const aiButton = !isCopy && <Button tone="outline" disabled={!hasPlan} onClick={() => setWriting(true)}>{t('ai.open')}</Button>
  const closeItem = () => { if (editing) store.clearReview(editing); setEditing(null) }
  const back = forAthlete ? `/atletas/${forAthlete.id}/entrenamientos` : inProgram ? `/rutinas/programas/${inProgram.id}` : isPlacing ? `/rutinas/programas/${place.programId}` : '/rutinas'
  const library = (blockKey: string | undefined, onDone?: () => void) => <Library catalog={catalog} canAdd={Boolean(blockKey)} onAdd={(exercise) => { if (blockKey) addTo(blockKey, exercise); onDone?.() }} />

  return (
    <>
      <Crumbs href={back} parent={forAthlete?.name ?? inProgram?.title ?? (isPlacing ? programs('program') : t('list'))} current={draft.title} />
      <PageHeader
        title={draft.title || t('untitled')}
        note={forAthlete ? t('onlyFor', { name: forAthlete.name, date: shortDay(forAthlete.date) }) : inProgram ? programs('onlyDay', { week: inProgram.week, day: dayName(inProgram.weekday) }) : <span className="flex flex-wrap items-center gap-x-4"><span>{t('count', { blocks: blocks.length, items: items.length })}</span>{hasPlan && !unresolved.length && <DraftStatus sync={sync} isStored={store.isStored} isDirty={isDirty} onRetry={store.retry} />}</span>}
        actions={<>
          {blocks.length > 0 && aiButton}
          <IconButton icon="undo" label={t('undo')} disabled={!canUndo} onClick={undo} />
          {!isCopy && isDirty && sync !== 'conflict' && <Button tone="quiet" busy={isBusy('discard')} onClick={() => store.startDiscard()}>{t('draft.discard')}</Button>}
          {builder.versions.length > 0 && <Button tone="quiet" onClick={() => setHistory(true)}>{t('versions.open')}</Button>}
          {!isCopy && !isPlacing && items.length > 0 && <Button tone="outline" busy={isSaving} disabled={!canSave || !draft.title.trim() || sync === 'conflict'} onClick={async () => { if (!isDirty || await startSave()) router.push(`/calendario?rutina=${builder.id}`) }}>{t(isDirty ? 'saveAssign' : 'assign')}</Button>}
          {isPlacing ? <Button busy={isSaving || isReturning} disabled={!items.length || !draft.title.trim() || !canSave || sync === 'conflict'} onClick={async () => { if (!isDirty || await startSave()) await startReturn() }}>{t('done')}</Button> : <Button busy={isSaving} disabled={!isDirty || !draft.title.trim() || !canSave || sync === 'conflict'} onClick={() => startSave()}>{t(!isDirty ? 'allSaved' : isCopy ? 'save' : 'done')}</Button>}
        </>}
      />
      {isPlacing && <Note>{programs('returning', { week: place.week, day: dayName(place.weekday) })}</Note>}
      {sync === 'conflict' && <Note tone="warn" live>
        <strong className="block">{t('draft.conflict')}</strong><p>{t('draft.conflictText')}</p>
        <div className="flex flex-wrap gap-2 pt-3">
          <Button small busy={isBusy('newer')} disabled={isBusy('mine')} onClick={() => store.startResolve('newer')}>{t('draft.newer')}</Button>
          <Button small tone="outline" busy={isBusy('mine')} disabled={isBusy('newer')} onClick={() => store.startResolve('mine')}>{t('draft.mine')}</Button>
        </div>
      </Note>}
      {!forAthlete && athletes.length > 0 && <label className="flex min-h-12 w-fit max-w-full items-center gap-2.5 rounded-full bg-surface pr-1.5 pl-[18px] font-semibold"><span className="whitespace-nowrap">{t('last.see')}</span>
        <select value={seen?.id ?? ''} onChange={(e) => last.choose(e.target.value || null)} className="h-11 min-w-0 rounded-full bg-bg px-3 font-bold text-ink"><option value="">{t('last.nobody')}</option>{athletes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
      </label>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {!blocks.length && <EmptyState title={t('empty')} text={t('emptyText')} action={aiButton} />}
          {unresolved.length > 0 && <Note tone="warn" live><strong className="block">{t('ai.unresolved', { count: unresolved.length })}</strong><button type="button" onClick={() => setEditing(unresolved[0].key)} className="min-h-11 font-bold underline underline-offset-4">{t('ai.resolve')}</button></Note>}
          {blocks.map((block, i) => (
            <BlockCard key={block.key} block={block} index={i} total={blocks.length} isActive={target?.key === block.key} names={names} lastOf={lastOf} ai={ai} units={units} formats={catalog.formats}
              onActive={() => setActive(block.key)} onEdit={setEditing} onDrop={drop} onAdd={() => { setActive(block.key); setAdding(block.key) }}
              onBlock={(part) => store.changeBlock(block.key, part)} onMove={(by) => store.moveBlock(block.key, by)} onRemove={() => store.removeBlock(block.key)} onReviewed={() => store.clearReview(block.key)} />
          ))}
          {ai.text && <details className="rounded-field bg-surface px-4"><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-link">{t('ai.original')}</summary><p className="pb-4 break-words whitespace-pre-line">{ai.text}</p></details>}
          {blocks.length < 20 && <AddBlock formats={catalog.formats.filter((f) => f.inUse)} canCreate={hasPlan} isSaving={isBusy('format')} onAdd={store.addBlock} onCreate={store.startCreateFormat} />}
        </div>
        <aside aria-label={t('panels.label')} className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-8">
          <div role="group" aria-label={t('panels.label')} className="grid grid-cols-3 gap-2">{PANELS.map((k) => <button key={k} type="button" aria-pressed={panel === k} onClick={() => setPanel(k)} className={`min-h-11 rounded-full px-2 font-bold ${panel === k ? 'bg-ink text-bg' : 'bg-surface hover:bg-surface-over active:bg-surface-down'}`}>{t(`panels.${k}`)}</button>)}</div>
          {panel === 'details' && <DetailsCard draft={draft} disciplines={catalog.disciplines} isAssigned={isCopy} onChange={store.change} />}
          {panel === 'library' && <Card title={t('library.title')} note={target ? t('library.text', { block: target.name }) : t('library.noBlock')}>{library(target?.key)}</Card>}
          {panel === 'muscles' && <MusclesCard items={items} catalog={catalog} />}
        </aside>
      </div>
      <Dialog open={adding !== null} onClose={() => setAdding(null)} title={t('library.title')}>{library(adding ?? undefined, () => setAdding(null))}</Dialog>
      <AiDialog open={writing} weightUnit={units.weight} onClose={() => setWriting(false)} onDraft={(answer, text) => { store.addAiDraft(answer, text); setWriting(false) }} />
      {current && isUnresolved(current) && <ResolveDialog key={current.key} missing={ai.missing[current.key]} catalog={catalog} isSaving={store.isCreating} onClose={() => setEditing(null)}
        onPick={(exercise) => { store.resolve(current.key, exercise.id, exercise.group); setEditing(store.nextUnresolved(current.key)) }} onRemove={() => { store.removeItem(current.key); setEditing(null) }}
        onCreate={async (form) => { const isDone = await store.startCreateExercise(current.key, form); if (isDone) setEditing(store.nextUnresolved(current.key)); return isDone }} />}
      {current && !isUnresolved(current) && <ItemDialog key={current.key} item={current} block={blocks.find((b) => b.items.includes(current))!} catalog={catalog} units={units} review={ai.review[current.key]} athlete={seen ? { name: firstName(seen.name), times: last.timesOf(current.exercise_id), max: last.maxOf(current.exercise_id) } : null} onClose={closeItem} onItem={store.changeItem} onPlace={placeItem} onRemove={() => { store.removeItem(current.key); setEditing(null) }} />}
      <VersionsDialog open={history} versions={builder.versions} timezone={timezone} onClose={() => setHistory(false)} onPick={(version) => { store.change(version); setHistory(false) }} />
    </>
  )
}
