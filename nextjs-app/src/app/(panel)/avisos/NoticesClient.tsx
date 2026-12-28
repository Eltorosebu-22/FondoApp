'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useNoticesStore } from '@/packages/hooks/useStore/useNoticesStore'
import type { NoticesInterface } from '@/packages/store/slices/notices.slice'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Chips } from '@/packages/ui/Field'
import { EmptyState, PageHeader } from '@/packages/ui/Layout'
import { dayOf, relativeDay, timeOf } from '@/packages/utils/dates'

const LINKS = { athletes: '/atletas', workouts: '/atletas', appointments: '/citas' }
export const NoticesClient = ({ initial }: { initial: NoticesInterface }) => {
  const t = useTranslations('notices')
  const { list, today, timezone, isSaving, startRead } = useNoticesStore(initial)
  const [filter, setFilter] = useState<'all' | keyof typeof LINKS>('all')
  const unread = list.filter((n) => !n.isRead).length
  const shown = list.filter((n) => filter === 'all' || n.category === filter)
  return (
    <>
      <PageHeader title={t('title')} note={unread ? t('unread', { count: unread }) : t('allRead')} actions={<><ButtonLink tone="quiet" href="/configuracion?seccion=avisos">{t('choose')}</ButtonLink>{unread > 0 && <Button tone="outline" busy={isSaving} onClick={() => startRead()}>{t('markAll')}</Button>}</>} />
      {!list.length ? <EmptyState title={t('empty')} text={t('emptyText')} /> : (
        <><Chips label={t('filter')} value={filter} onPick={setFilter} options={(['all', 'athletes', 'workouts', 'appointments'] as const).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
          <ul className="overflow-hidden rounded-card border border-surface">
            {shown.map((n) => (
              <li key={n.id} className="border-t border-surface first:border-t-0"><Link href={LINKS[n.category]} onClick={() => { if (!n.isRead) void startRead(n.id) }} className={`flex min-h-16 items-center gap-4 px-5 py-3.5 hover:bg-surface ${n.isRead ? '' : 'bg-soft'}`}>
                <span className={`size-2.5 shrink-0 rounded-full ${n.isRead ? '' : 'bg-[#FF8A3D]'}`}>{!n.isRead && <span className="sr-only">{t('new')}</span>}</span>
                <span className="min-w-0 flex-1"><strong className="block break-words">{n.title}</strong>{n.body && <span className="block text-mute">{n.body}</span>}</span>
                <span className="text-right text-[14px] leading-5 text-mute">{relativeDay(dayOf(n.at, timezone), today)}<br />{timeOf(n.at, timezone)}</span>
              </Link></li>
            ))}
            {!shown.length && <li className="p-10 text-center text-mute">{t('none')}</li>}
          </ul></>
      )}
    </>
  )
}
