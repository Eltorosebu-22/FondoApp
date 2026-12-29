'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useBuilderStore } from '@/packages/hooks/useStore/useBuilderStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { UnitsInterface } from '@/packages/types/SessionInterface'
import type { BuilderInterface, CatalogInterface, ExerciseInterface, ItemInterface } from '@/packages/types/WorkoutInterface'
import { Button, IconButton } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Card, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { shortDay } from '@/packages/utils/dates'
import { allItems, newKey } from '@/packages/utils/workout'
import { AddBlock } from './AddBlock'
import { BlockCard } from './BlockCard'
import { DetailsCard } from './DetailsCard'
import { ItemDialog } from './ItemDialog'
import { Library } from './Library'
import { MusclesCard } from './MusclesCard'
import { VersionsDialog } from './VersionsDialog'

type Props = { initial: BuilderInterface; catalog: CatalogInterface; units: UnitsInterface; timezone: string }

const itemFor = (exercise: ExerciseInterface): ItemInterface => exercise.group === 'cardio'
  ? { key: newKey(), type: 'cardio', exercise_id: exercise.id, duration_ms: 300_000 }
  : { key: newKey(), type: 'exercise', exercise_id: exercise.id, sets: 3, reps: 10, rest_ms: 90_000 }

const PANELS = ['details', 'library', 'muscles'] as const

export const BuilderClient = ({ initial, catalog, units, timezone }: Props) => {
  const t = useTranslations('builder')
  const router = useRouter()
  const { hasPlan } = useSessionStore()
  const store = useBuilderStore(initial)
  const { builder, draft, isDirty, isSaving, canUndo, placeItem, startSave, undo } = store
  const blocks = draft.content.blocks
  const [active, setActive] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [history, setHistory] = useState(false)
  const [panel, setPanel] = useState<(typeof PANELS)[number]>('library')
  const target = blocks.find((b) => b.key === active) ?? blocks.at(-1)
  const names = new Map(catalog.exercises.map((e) => [e.id, e.name]))
  const items = allItems(draft.content)
  const current = items.find((i) => i.key === editing)
  const forAthlete = builder.athlete
  const addTo = (blockKey: string, exercise: ExerciseInterface) => placeItem(itemFor(exercise), blockKey, null)
  const drop = (data: string, blockKey: string, before: string | null) => {
    const [kind, id] = data.split(':')
    const exercise = kind === 'ejercicio' && catalog.exercises.find((e) => e.id === id)
    const item = exercise ? itemFor(exercise) : kind === 'puesto' && items.find((i) => i.key === id)
    if (item) placeItem(item, blockKey, before)
  }
  const back = forAthlete ? `/atletas/${forAthlete.id}/entrenamientos` : '/rutinas'
  const library = (blockKey: string | undefined, onDone?: () => void) => <Library catalog={catalog} canAdd={Boolean(blockKey)} onAdd={(exercise) => { if (blockKey) addTo(blockKey, exercise); onDone?.() }} />

  return (
    <>
      <nav aria-label={t('path')} className="flex gap-2 text-mute"><Link href={back} className="font-semibold text-link underline-offset-4 hover:underline">{forAthlete?.name ?? t('list')}</Link><span aria-hidden="true">/</span><span className="truncate">{draft.title}</span></nav>
      <PageHeader
        title={draft.title || t('untitled')}
        note={forAthlete ? t('onlyFor', { name: forAthlete.name, date: shortDay(forAthlete.date) }) : t('count', { blocks: blocks.length, items: items.length })}
        actions={<>
          <IconButton icon="undo" label={t('undo')} disabled={!canUndo} onClick={undo} />
          {builder.versions.length > 0 && <Button tone="quiet" onClick={() => setHistory(true)}>{t('versions.open')}</Button>}
          {!forAthlete && items.length > 0 && <Button tone="outline" busy={isSaving} disabled={!hasPlan} onClick={async () => { if (!isDirty || await startSave()) router.push(`/calendario?rutina=${builder.id}`) }}>{t(isDirty ? 'saveAssign' : 'assign')}</Button>}
          <Button busy={isSaving} disabled={!isDirty || !draft.title.trim() || !hasPlan} onClick={() => startSave()}>{isDirty ? t('save') : t('allSaved')}</Button>
        </>}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {!blocks.length && <EmptyState title={t('empty')} text={t('emptyText')} />}
          {blocks.map((block, i) => (
            <BlockCard key={block.key} block={block} index={i} total={blocks.length} isActive={target?.key === block.key} names={names} units={units} formats={catalog.formats}
              onActive={() => setActive(block.key)} onEdit={setEditing} onDrop={drop} onAdd={() => { setActive(block.key); setAdding(block.key) }}
              onBlock={(part) => store.changeBlock(block.key, part)} onMove={(by) => store.moveBlock(block.key, by)} onRemove={() => store.removeBlock(block.key)} />
          ))}
          {blocks.length < 20 && <AddBlock formats={catalog.formats.filter((f) => f.inUse)} onAdd={store.addBlock} />}
        </div>
        <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-8">
          <div role="group" aria-label={t('panels.label')} className="grid grid-cols-3 gap-2">{PANELS.map((k) => <button key={k} type="button" aria-pressed={panel === k} onClick={() => setPanel(k)} className={`min-h-11 rounded-full px-2 font-bold ${panel === k ? 'bg-ink text-bg' : 'bg-surface hover:bg-surface-over active:bg-surface-down'}`}>{t(`panels.${k}`)}</button>)}</div>
          {panel === 'details' && <DetailsCard draft={draft} isAssigned={Boolean(forAthlete)} onChange={store.change} />}
          {panel === 'library' && <Card title={t('library.title')} note={target ? t('library.text', { block: target.name }) : t('library.noBlock')}>{library(target?.key)}</Card>}
          {panel === 'muscles' && <MusclesCard items={items} catalog={catalog} />}
        </aside>
      </div>
      <Dialog open={adding !== null} onClose={() => setAdding(null)} title={t('library.title')}>{library(adding ?? undefined, () => setAdding(null))}</Dialog>
      {current && <ItemDialog key={current.key} item={current} block={blocks.find((b) => b.items.includes(current))!} catalog={catalog} units={units} onClose={() => setEditing(null)} onItem={store.changeItem} onPlace={placeItem} onRemove={() => { store.removeItem(current.key); setEditing(null) }} />}
      <VersionsDialog open={history} versions={builder.versions} timezone={timezone} onClose={() => setHistory(false)} onPick={(version) => { store.change(version); setHistory(false) }} />
    </>
  )
}
