'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { PhaseBar } from '@/packages/components/programs/PhaseBar'
import { useProgramStore } from '@/packages/hooks/useStore/useProgramStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { FollowerInterface } from '@/packages/types/EnrollmentInterface'
import type { ProgramInterface, TemplateInterface } from '@/packages/types/ProgramInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Crumbs } from '@/packages/ui/Crumbs'
import { Dialog } from '@/packages/ui/Dialog'
import { TextField } from '@/packages/ui/Field'
import { PageHeader } from '@/packages/ui/Layout'
import { Note } from '@/packages/ui/Note'
import { daysAt, MAX_WEEKS } from '@/packages/utils/program'
import { FollowersDialog } from './components/FollowersDialog'
import { TemplateList } from './components/TemplateList'
import { WeekRow } from './components/WeekRow'

type Props = { initial: ProgramInterface; templates: TemplateInterface[]; discipline: string; today: string; followers: FollowerInterface[] }
const DAYS = ['1', '2', '3', '4', '5', '6', '7'] as const

export const ProgramClient = ({ initial, templates, discipline, today, followers }: Props) => {
  const t = useTranslations('programs')
  const { hasPlan } = useSessionStore()
  const store = useProgramStore(initial, templates)
  const { program } = store
  const [picked, setPicked] = useState<string | null>(null) // plantilla que se está poniendo
  const [selected, setSelected] = useState<string | null>(null) // día que se tocó
  const [adding, setAdding] = useState<{ week: number; weekday: number } | null>(null)
  const [title, setTitle] = useState(program.title)
  const [goal, setGoal] = useState(program.goal)
  const [name, setName] = useState('')
  const [isAsking, setIsAsking] = useState(false)
  const behind = followers.filter((f) => f.isStale || program.version > initial.version || store.isPending)
  const template = templates.find((x) => x.id === picked)
  const day = program.days.find((d) => d.id === selected)
  const pick = (id: string) => { setPicked(id === picked ? null : id); setSelected(null) }
  const tapDay = (id: string) => {
    const there = program.days.find((d) => d.id === id)
    if (!template || !there) setSelected(id === selected ? null : id)
    else if (there.workoutId === template.id) store.remove(id)
    else store.add(template.id, there.week, there.weekday)
  }
  const tapEmpty = (week: number, weekday: number) => {
    const same = template && daysAt(program, week, weekday).find((d) => d.workoutId === template.id)
    if (same) store.remove(same.id)
    else if (template) store.add(template.id, week, weekday)
    else setAdding({ week, weekday })
  }
  const drop = (data: string, week: number, weekday: number) => {
    const [kind, id] = data.split(':')
    if (kind === 'plantilla') store.add(id, week, weekday)
    if (kind === 'dia') store.move(id, week, weekday)
  }
  const place = (week: number, weekday: number) => t('place', { week, day: t(`days.${weekday as 1}`) })
  const status = !hasPlan ? null : store.isOffline
    ? <span className="flex items-center gap-2 text-warn-ink">{t('offline')}<button type="button" onClick={store.retry} className="min-h-11 font-bold underline underline-offset-4">{t('retry')}</button></span>
    : <span>{t(store.isPending ? 'saving' : 'saved')}</span>

  return (
    <>
      <Crumbs href="/rutinas/programas" parent={t('title')} current={program.title} />
      <PageHeader title={program.title} note={<span className="flex flex-wrap items-center gap-x-4"><span>{t('summary', { weeks: program.phases.length, count: program.days.length })}</span><span role="status" className="text-[14px] font-semibold">{status}</span></span>}
        actions={<><Button tone="outline" icon="undo" disabled={!store.canUndo || !hasPlan} onClick={() => { store.undo(); setSelected(null) }}>{t('undo')}</Button>{program.days.length > 0 && hasPlan && <ButtonLink tone="outline" href={`/calendario/programas?programa=${program.id}`}>{t('assign')}</ButtonLink>}{behind.length && hasPlan ? <Button onClick={() => setIsAsking(true)}>{t('done')}</Button> : <ButtonLink href="/rutinas/programas">{t('done')}</ButtonLink>}</>} />
      {behind.length > 0 && hasPlan && <Note tone="warn">{t('followers.behind', { count: behind.length })} <button type="button" onClick={() => setIsAsking(true)} className="min-h-6 font-bold underline underline-offset-4">{t('followers.choose')}</button></Note>}
      <fieldset disabled={!hasPlan} className="contents">
        <div className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[320px_300px_minmax(0,1fr)]">
          <TextField label={t('name')} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => { if (title.trim()) store.rename(title, goal); else setTitle(program.title) }} />
          <TextField label={t('goal')} maxLength={120} placeholder={t('goalHint')} value={goal} onChange={(e) => setGoal(e.target.value)} onBlur={() => store.rename(title.trim() ? title : program.title, goal)} />
          <div className="pb-1.5 md:col-span-2 xl:col-span-1"><PhaseBar phases={program.phases} /></div>
        </div>
        <p className="text-mute">{t('copies')}</p>
        <div className="grid items-start gap-[18px] xl:grid-cols-[220px_minmax(0,1fr)]">
          <section aria-label={t('templates')} className="hidden max-h-[calc(100dvh-64px)] flex-col overflow-y-auto rounded-card border border-surface bg-bg p-[18px] xl:sticky xl:top-8 xl:flex">
            <h2>{t('templates')}</h2><p className="pb-2.5 text-[14px] leading-5 text-mute">{t('templatesText')}</p>
            <TemplateList templates={templates} picked={picked} onPick={pick} canDrag={hasPlan} />
          </section>
          <section aria-label={t('weeksPhases')} className="min-w-0 overflow-hidden rounded-card border border-surface bg-bg">
            <div aria-hidden="true" className="hidden bg-soft py-[11px] font-bold lg:grid lg:grid-cols-[168px_repeat(7,minmax(0,1fr))_84px]"><span className="pl-4">{t('weekPhase')}</span>{DAYS.map((d) => <span key={d} className="text-center">{t(`short.${d}`)}</span>)}</div>
            {program.phases.map((phase, i) => (
              <WeekRow key={i} week={i + 1} phase={phase} program={program} selected={selected} picked={template?.id ?? null} canRemove={program.phases.length > 1} canDuplicate={program.phases.length < MAX_WEEKS} canDrag={hasPlan} placeOf={place}
                onPhase={(next) => store.setPhase(i + 1, next)} onDuplicate={() => store.duplicateWeek(i + 1)} onRemove={() => { store.removeWeek(i + 1); setSelected(null) }} onDay={tapDay} onEmpty={(weekday) => tapEmpty(i + 1, weekday)} onDrop={(data, weekday) => drop(data, i + 1, weekday)} />
            ))}
            {program.phases.length < MAX_WEEKS && <div className="border-t border-surface px-3.5 py-2.5"><Button small tone="text" icon="plus" onClick={store.addWeek}>{t('addWeek')}</Button></div>}
          </section>
        </div>
      </fieldset>
      {(template || day) && hasPlan && (
        <section data-bar aria-label={template ? t('placing', { name: template.title }) : day!.title} className="on-night sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-card bg-night px-6 py-3.5 text-white shadow-[0_10px_30px_rgba(14,22,56,.3)]">
          <div className="min-w-[200px] flex-1"><strong className="block break-words">{template ? t('placing', { name: template.title }) : day!.title}</strong><span className="text-[14px] leading-5">{template ? t('placingText') : `${place(day!.week, day!.weekday)}${day!.isCustom ? `. ${t('custom')}` : ''}`}</span></div>
          {!template && day && <>
            <ButtonLink small tone="plain" href={`/rutinas/programas/${program.id}/${day.id}`} aria-disabled={store.isPending} onClick={(e) => { if (store.isPending) e.preventDefault() }}>{t('adjust')}</ButtonLink>
            {program.phases.length > 1 && <Button small tone="plain" onClick={() => store.repeat(day)}>{t('repeat')}</Button>}
            <Button small tone="plain" onClick={() => { store.remove(day.id); setSelected(null) }}>{t('remove')}</Button>
          </>}
          <Button small tone="now" onClick={() => { setPicked(null); setSelected(null) }}>{t(template ? 'done' : 'close')}</Button>
        </section>
      )}
      <FollowersDialog open={isAsking} followers={behind} busy={store.isBusy('followers') || store.isPending} onClose={() => setIsAsking(false)} onApply={(ids, replace) => void store.startUpdate(ids, today, replace)} />
      <Dialog open={adding !== null} onClose={() => setAdding(null)} title={t('choose')} note={adding ? place(adding.week, adding.weekday) : ''}>
        <TemplateList templates={templates} picked={null} onPick={(id) => { if (adding) store.add(id, adding.week, adding.weekday); setAdding(null) }} />
        <form className="flex flex-col gap-3 border-t border-surface pt-4" onSubmit={(e) => { e.preventDefault(); if (adding) void store.startCreateWorkout(name.trim(), discipline, adding.week, adding.weekday) }}>
          <TextField label={t('newWorkout')} hint={t('newWorkoutText')} required maxLength={120} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" tone="outline" icon="plus" busy={store.isBusy('workout')} disabled={store.isPending}>{t('createWorkout')}</Button>
        </form>
      </Dialog>
    </>
  )
}
