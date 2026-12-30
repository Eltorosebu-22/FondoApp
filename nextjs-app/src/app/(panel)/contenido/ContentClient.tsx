'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useContentStore } from '@/packages/hooks/useStore/useContentStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { ContentItemInterface, ContentPageInterface } from '@/packages/types/ContentInterface'
import { Button } from '@/packages/ui/Button'
import { Chips } from '@/packages/ui/Field'
import { IconTile } from '@/packages/ui/IconTile'
import { Crumbs } from '@/packages/ui/Crumbs'
import { Badge, Card, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { ContentDialog } from './ContentDialog'

const ICONS = { video: 'video', tip: 'content', workout: 'workouts' } as const
export const ContentClient = ({ initial }: { initial: ContentPageInterface }) => {
  const t = useTranslations('content')
  const common = useTranslations('common')
  const { hasPlan } = useSessionStore()
  const store = useContentStore(initial)
  const { items, isListed } = store.data
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState<ContentItemInterface | null>(null)
  const alive = items.filter((x) => !x.isDeleted)
  const list = items.filter((x) => (filter === 'deleted' ? x.isDeleted : !x.isDeleted && (filter === 'all' || x.audience === filter)))
  const add = hasPlan && <Button icon="plus" onClick={() => setEditing({ id: '', kind: 'video', title: '', body: '', videoUrl: '', audience: 'athletes', isDeleted: false, removedReason: null })}>{t('add')}</Button>
  const status = (x: ContentItemInterface) => x.removedReason ? <Badge tone="err">{t('status.taken')}</Badge>
    : x.audience === 'athletes' ? <Badge>{t('status.athletes')}</Badge> : isListed ? <Badge tone="ok">{t('status.public')}</Badge> : <Badge tone="warn">{t('status.waiting')}</Badge>
  return (
    <>
      <Crumbs href="/configuracion" parent={common('menu.settings')} current={t('title')} />
      <PageHeader title={t('title')} note={t('note')} actions={add} />
      {!items.length ? <EmptyState title={t('empty')} text={t('emptyText')} /> : (
        <Card className="max-w-[900px]" title={t('yours')} action={<Chips tone="night" label={t('filter')} value={filter} onPick={setFilter} options={[{ value: 'all', label: t('all') }, { value: 'athletes', label: t('status.athletes') }, { value: 'public', label: t('everyone') }, ...(items.length > alive.length ? [{ value: 'deleted', label: t('deletedOnes') }] : [])]} />}>
          <ul>
            {list.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-4 border-t border-surface py-3.5">
                <IconTile name={ICONS[x.kind]} size={52} />
                <div className="min-w-0 flex-1 basis-52"><strong className="block break-words">{x.title}</strong><span className="text-mute">{t(`kinds.${x.kind}`)}</span>{x.removedReason && <p className="text-[14px] text-err-ink">{t('takenWhy', { reason: x.removedReason })}</p>}</div>
                {status(x)}
                {hasPlan && (x.isDeleted ? <Button small tone="outline" busy={store.isSaving} onClick={() => store.startRemove(x)}>{t('restore')}</Button> : <Button small tone="text" onClick={() => setEditing(x)}>{t('edit')}</Button>)}
              </li>
            ))}
            {!list.length && <li className="p-10 text-center text-mute">{t('none')}</li>}
          </ul>
        </Card>
      )}
      {editing && <ContentDialog key={editing.id || 'new'} item={editing} store={store} onClose={() => setEditing(null)} />}
    </>
  )
}
