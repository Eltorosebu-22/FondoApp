'use client'

import { useTranslations } from 'next-intl'
import { useRosterStore } from '@/packages/hooks/useStore/useRosterStore'
import type { HomeInterface } from '@/packages/types/HomeInterface'
import type { RosterInterface } from '@/packages/types/RosterInterface'
import { ButtonLink } from '@/packages/ui/Button'
import { IconTile } from '@/packages/ui/IconTile'
import { NavIcon } from '@/packages/ui/NavIcon'
import { Avatar, Badge, Card, PageHeader } from '@/packages/ui/Layout'
import { longDay, shortDay } from '@/packages/utils/dates'
import { firstName } from '@/packages/utils/text'
import { RequestCards } from '../atletas/components/RequestCards'
import { useAttentionText } from '../atletas/components/useAttentionText'

const ROW = 'flex flex-wrap items-center gap-3.5 border-t border-surface py-3.5'

export const HomeClient = ({ home, initialRoster }: { home: HomeInterface; initialRoster: RosterInterface }) => {
  const t = useTranslations('home')
  const common = useTranslations('common')
  const attentionText = useAttentionText()
  const { roster } = useRosterStore(initialRoster)
  const programs = home.programs.filter((p) => roster.athletes.some((a) => a.userId === p.athleteId && a.status === 'active'))
  // En pausa no tiene rutinas a propósito: ya sale su propio aviso.
  const isPaused = (id: string) => programs.some((p) => p.athleteId === id && p.kind === 'paused')
  const needy = roster.athletes.map((a) => ({ ...a, attention: a.attention.filter((r) => r.type !== 'no_workouts' || !isPaused(a.userId)) })).filter((a) => a.status === 'active' && a.attention.length)
  const nameOf = (id: string) => roster.athletes.find((a) => a.userId === id)?.name ?? ''
  const sessions = home.sessions.filter((s) => nameOf(s.athleteId))
  const steps = [
    { show: !home.hasPlan, title: t('start.plan'), text: t('start.planText'), href: '/plan', icon: 'card' as const },
    { show: !roster.athletes.length, title: t('start.invite'), text: t('start.inviteText'), href: '/atletas', icon: 'athletes' as const },
    { show: !home.workouts, title: t('start.workout'), text: t('start.workoutText'), href: '/rutinas', icon: 'workouts' as const },
  ].filter((step) => step.show)

  return (
    <>
      <PageHeader title={t('hello', { name: firstName(home.name) })} note={longDay(home.today)} actions={<ButtonLink tone="outline" href="/citas"><NavIcon name="appointments" accent="var(--link)" size={20} />{t('appointments', { count: home.appointments })}</ButtonLink>} />
      <RequestCards initial={initialRoster} />
      {steps.length > 0 && (
        <Card title={t('start.title')}>
          {steps.map((step, i) => (
            <div key={step.href} className={ROW}>
              <IconTile name={step.icon} />
              <div className="min-w-0 flex-1 basis-52"><strong>{step.title}</strong><p className="text-mute">{step.text}</p></div>
              <ButtonLink small tone={i ? 'outline' : 'primary'} href={step.href}>{common('view')}</ButtonLink>
            </div>
          ))}
        </Card>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card title={t('attention.title')} note={t('attention.text')}>
          {needy.map((a) => (
            <div key={a.userId} className={ROW}>
              <Avatar name={a.name} />
              <div className="min-w-0 flex-1 basis-32"><strong>{a.name}</strong><p className="text-mute">{attentionText(a.attention[0])}</p></div>
              {a.attention[0].type === 'no_workouts'
                ? <ButtonLink small tone="outline" href={`/atletas/${a.userId}/entrenamientos`}>{t('assign')}</ButtonLink>
                : <ButtonLink small tone="outline" href={`/atletas/${a.userId}`}>{common('view')}</ButtonLink>}
            </div>
          ))}
          {programs.map((p) => (
            <div key={`${p.athleteId}-${p.title}-${p.kind}`} className={ROW}>
              <Avatar name={nameOf(p.athleteId)} />
              <div className="min-w-0 flex-1 basis-32"><strong>{nameOf(p.athleteId)}</strong><p className="text-mute">{t(`programs.${p.kind}`, { title: p.title, date: shortDay(p.date).toLowerCase() })}</p></div>
              <ButtonLink small tone="outline" href={`/calendario/atleta?atleta=${p.athleteId}`}>{common('view')}</ButtonLink>
            </div>
          ))}
          {!needy.length && !programs.length && <p className="text-mute">{t('attention.empty')}</p>}
        </Card>
        <Card title={t('today.title')} note={sessions.length ? t('today.text', { done: sessions.filter((s) => s.status === 'completed').length, total: sessions.length }) : undefined}>
          {sessions.map((s) => (
            <div key={s.id} className={ROW}>
              <Avatar name={nameOf(s.athleteId)} />
              <div className="min-w-0 flex-1 basis-32"><strong>{nameOf(s.athleteId)}</strong><p className="text-mute">{s.title}</p></div>
              {s.status === 'completed' ? <Badge tone="ok">{t('today.done')}</Badge> : s.status === 'in_progress' ? <Badge tone="now">{t('today.doing')}</Badge> : <Badge>{t('today.todo')}</Badge>}
              {s.status === 'completed' && <ButtonLink small tone="outline" href={`/atletas/${s.athleteId}/resultados`}>{common('view')}</ButtonLink>}
            </div>
          ))}
          {!sessions.length && <p className="text-mute">{t('today.empty')}</p>}
        </Card>
      </div>
    </>
  )
}
