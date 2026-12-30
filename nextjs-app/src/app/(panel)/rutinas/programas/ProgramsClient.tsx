'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { PhaseBar } from '@/packages/components/programs/PhaseBar'
import { RoutineTabs } from '@/packages/components/programs/RoutineTabs'
import { useProgramsStore } from '@/packages/hooks/useStore/useProgramsStore'
import type { ProgramsInterface } from '@/packages/store/slices/programs.slice'
import { Button, ButtonLink, IconButton } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, TextField } from '@/packages/ui/Field'
import { EmptyState, PageHeader } from '@/packages/ui/Layout'
import { Stepper } from '@/packages/ui/Stepper'
import { MAX_WEEKS } from '@/packages/utils/program'

const GRID = 'lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_170px_310px] lg:gap-5'

export const ProgramsClient = ({ initial }: { initial: ProgramsInterface }) => {
  const t = useTranslations('programs')
  const common = useTranslations('common')
  const { data: { programs, hasPlan }, isBusy, startCreate, startCopy, startDelete } = useProgramsStore(initial)
  const [showDeleted, setShowDeleted] = useState(false)
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [weeks, setWeeks] = useState(4)
  const hasDeleted = programs.some((p) => p.deleted)
  const isDeleted = showDeleted && hasDeleted
  const list = programs.filter((p) => p.deleted === isDeleted)
  const submit = (e: FormEvent) => { e.preventDefault(); void startCreate(title.trim(), weeks) }
  const create = hasPlan ? <Button icon="plus" onClick={() => setCreating(true)}>{t('new')}</Button> : <ButtonLink href="/plan">{common('plan.see')}</ButtonLink>
  return (
    <>
      <PageHeader title={t('section')} note={hasPlan ? t('note') : common('plan.needed')} actions={create} />
      <div className="flex flex-wrap items-center justify-between gap-4"><RoutineTabs />{hasDeleted && <Chips label={t('show')} value={isDeleted ? 'deleted' : 'alive'} onPick={(v) => setShowDeleted(v === 'deleted')} options={[{ value: 'alive', label: t('alive') }, { value: 'deleted', label: t('deletedOnes') }]} />}</div>
      {isDeleted && <p className="text-mute">{t('deletedText')}</p>}
      {!list.length ? <EmptyState title={t('empty')} text={t('emptyText')} /> : (
        <section className="overflow-hidden rounded-card border border-surface bg-bg">
          <div aria-hidden="true" className={`hidden bg-soft px-6 py-3 font-semibold text-mute ${GRID}`}><span>{t('program')}</span><span>{t('weeksPhases')}</span><span>{t('takes')}</span></div>
          <ul>
            {list.map((p) => (
              <li key={p.id} className={`flex flex-col gap-3 border-t border-surface px-5 py-4 first:border-t-0 sm:px-6 lg:min-h-24 lg:items-center ${GRID}`}>
                <div className="min-w-0">{p.deleted ? <strong className="break-words">{p.title}</strong> : <Link href={`/rutinas/programas/${p.id}`} className="font-bold break-words underline-offset-4 hover:underline">{p.title}</Link>}{p.goal && <p className="break-words text-mute">{t('endsIn', { goal: p.goal })}</p>}</div>
                <PhaseBar phases={p.phases} />
                <span>{t('weeks', { count: p.phases.length })}{!p.deleted && <span className="block text-[14px] leading-5 text-mute">{t('following', { count: p.followers })}</span>}</span>
                {hasPlan && <div className="flex items-center lg:justify-end">{p.deleted ? <Button small tone="outline" busy={isBusy(p.id)} onClick={() => startDelete(p)}>{t('restore')}</Button> : <>
                  <ButtonLink small tone="text" href={`/rutinas/programas/${p.id}`}>{t('edit')}</ButtonLink>
                  <Button small tone="text" busy={isBusy(p.id)} onClick={() => startCopy(p)}>{t('copy')}</Button>
                  <ButtonLink small tone="text" href={`/calendario/programas?programa=${p.id}`}>{t('assignOne')}</ButtonLink>
                  <IconButton icon="trash" label={t('deleteOne', { name: p.title })} disabled={isBusy(p.id)} onClick={() => startDelete(p)} />
                </>}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Dialog open={creating} onClose={() => setCreating(false)} title={t('new')} note={t('newNote')}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField label={t('name')} required maxLength={120} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Stepper label={t('howMany')} value={weeks} min={1} max={MAX_WEEKS} onStep={setWeeks} />
          <Button type="submit" busy={isBusy('create')}>{t('create')}</Button>
        </form>
      </Dialog>
    </>
  )
}
