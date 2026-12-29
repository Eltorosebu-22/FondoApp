'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useNoticesStore } from '@/packages/hooks/useStore/useNoticesStore'
import type { NoticesInterface } from '@/packages/store/slices/notices.slice'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Chips } from '@/packages/ui/Field'
import { IconTile } from '@/packages/ui/IconTile'
import { EmptyState, PageHeader } from '@/packages/ui/Layout'
import { dayOf, relativeDay, timeOf } from '@/packages/utils/dates'

const ICONS = { athletes: 'athletes', workouts: 'home', appointments: 'appointments' } as const
const LINKS = { athletes: '/atletas', workouts: '/atletas', appointments: '/citas' }
export const NoticesClient = ({ initial }: { initial: NoticesInterface }) => {
  const t = useTranslations('notices')
  const { list, today, timezone, isSaving, startRead } = useNoticesStore(initial)
  const [filter, setFilter] = useState<'all' | keyof typeof LINKS>('all')
  const unread = list.filter((n) => !n.isRead).length
  const shown = list.filter((n) => filter === 'all' || n.category === filter)
  return (
    <>
      <PageHeader title={t('title')} note={unread ? t('unread', { count: unread }) : t('allRead')} actions={<>{unread > 0 && <Button tone="outline" busy={isSaving} onClick={() => startRead()}>{t('markAll')}</Button>}<ButtonLink tone="plain" href="/configuracion?seccion=avisos">{t('choose')}</ButtonLink></>} />
      {!list.length ? <EmptyState title={t('empty')} text={t('emptyText')} /> : (
        <><Chips label={t('filter')} value={filter} onPick={setFilter} options={(['all', 'athletes', 'workouts', 'appointments'] as const).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
          <ul className="max-w-[860px] overflow-hidden rounded-card border border-surface bg-bg">
            {shown.map((n) => (
              <li key={n.id} className="border-t border-surface first:border-t-0"><Link href={LINKS[n.category]} onClick={() => { if (!n.isRead) void startRead(n.id) }} className={`flex min-h-[76px] items-center gap-4 px-5 py-3 hover:bg-outline-over sm:px-6 ${n.isRead ? '' : 'bg-soft'}`}>
                <IconTile round name={ICONS[n.category]} />
                <span className="min-w-0 flex-1"><span className="block font-bold break-words">{n.title}</span>{n.body && <span className="block text-mute">{n.body}</span>}</span>
                <span className="text-right text-[14px] leading-5 text-mute">{relativeDay(dayOf(n.at, timezone), today)}, {timeOf(n.at, timezone)}</span>
                <span className={`size-2.5 shrink-0 rounded-full ${n.isRead ? '' : 'bg-unread'}`}>{!n.isRead && <span className="sr-only">{t('new')}</span>}</span>
              </Link></li>
            ))}
            {!shown.length && <li className="p-10 text-center text-mute">{t('none')}</li>}
          </ul></>
      )}
    </>
  )
}
