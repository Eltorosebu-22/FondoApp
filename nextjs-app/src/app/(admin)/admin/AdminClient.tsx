'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ProfilePreview } from '@/packages/components/ProfilePreview'
import { useAdminStore } from '@/packages/hooks/useStore/useAdminStore'
import type { AdminInterface } from '@/packages/types/AdminInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, SearchField, Switch, TextArea } from '@/packages/ui/Field'
import { Badge, Card, EmptyState, PageHeader } from '@/packages/ui/Layout'
import { Stat } from '@/packages/ui/Stat'
import { dayOf, relativeDay } from '@/packages/utils/dates'
import { matches } from '@/packages/utils/text'

export const AdminClient = ({ initial }: { initial: AdminInterface }) => {
  const t = useTranslations('admin')
  const { coaches, today, isBusy, startList, startReject, startVerify, startOpenFile } = useAdminStore(initial)
  const waiting = coaches.filter((c) => c.askedAt)
  const [filter, setFilter] = useState<'waiting' | 'listed' | 'all'>('waiting')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [reason, setReason] = useState<string | null>(null)
  const list = (filter === 'waiting' ? [...waiting].sort((a, b) => a.askedAt!.localeCompare(b.askedAt!)) : filter === 'listed' ? coaches.filter((c) => c.isListed) : coaches).filter((c) => matches(c.form.brand, query))
  const coach = list.find((c) => c.tenantId === picked) ?? list[0]
  return (
    <>
      <PageHeader title={t('title')} note={t('note')} />
      <div className="grid gap-4 sm:grid-cols-3"><Stat label={t('waiting')} value={String(waiting.length)} /><Stat label={t('listed')} value={String(coaches.filter((c) => c.isListed && c.hasPlan).length)} /><Stat label={t('verified')} value={String(coaches.filter((c) => c.isVerified).length)} /></div>
      <div className="flex flex-wrap items-center gap-4"><SearchField label={t('search')} value={query} onSearch={setQuery} /><Chips label={t('filter')} value={filter} onPick={(f) => { setFilter(f); setPicked(null) }} options={(['waiting', 'listed', 'all'] as const).map((f) => ({ value: f, label: t(`filters.${f}`) }))} /></div>
      {!coach ? <EmptyState title={t(filter === 'waiting' ? 'noWaiting' : 'none')} /> : (
        <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          <ul className="flex flex-col gap-2">{list.slice(0, 100).map((c) => <li key={c.tenantId}><button type="button" aria-pressed={c === coach} onClick={() => setPicked(c.tenantId)} className={`flex min-h-16 w-full items-center gap-3 rounded-[20px] border-2 px-4 py-2.5 text-left ${c === coach ? 'border-primary bg-surface' : 'border-surface'}`}><span className="min-w-0 flex-1"><strong className="block truncate">{c.form.brand || t('noName')}</strong><span className="text-[14px] text-mute">{c.askedAt ? relativeDay(dayOf(c.askedAt, 'America/Mexico_City'), today) : c.form.city}</span></span>{c.askedAt ? <Badge tone="warn">{t('pending')}</Badge> : c.isListed && <Badge tone="ok">{t('visible')}</Badge>}</button></li>)}</ul>
          <div className="flex min-w-0 flex-col gap-6">
            <ProfilePreview form={coach.form} profile={coach} />
            <Card title={t('certs')}>{coach.certifications.length ? <ul>{coach.certifications.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-3 border-t border-surface py-3"><span className="min-w-0 flex-1">{[c.name, c.issuer, c.year].filter(Boolean).join(', ')}</span><Button small tone="quiet" busy={isBusy('file')} onClick={() => startOpenFile(coach.tenantId, c.id)}>{t('see')}</Button></li>)}</ul> : <p className="text-mute">{t('noCerts')}</p>}</Card>
            <Card>
              <Switch label={t('badge')} hint={t('badgeText')} checked={coach.isVerified} disabled={isBusy('verify')} onToggle={(on) => startVerify(coach.tenantId, on)} />
              {!coach.hasPlan && <p className="border-t border-surface py-3 text-mute">{t('noPlan')}</p>}
              <div className="flex flex-wrap gap-2.5 pt-2">{coach.isListed ? <Button tone="danger" busy={isBusy('list')} onClick={() => startList(coach.tenantId, false)}>{t('hide')}</Button>
                : <>{coach.askedAt && <Button tone="danger" onClick={() => setReason('')}>{t('reject')}</Button>}<Button busy={isBusy('list')} disabled={!coach.form.brand || !coach.form.slug} onClick={() => startList(coach.tenantId, true)}>{t('approve')}</Button></>}</div>
            </Card>
          </div>
        </div>
      )}
      <Dialog open={reason !== null} onClose={() => setReason(null)} title={t('reject')} note={t('rejectText')}>
        <TextArea label={t('reason')} maxLength={500} value={reason ?? ''} onChange={(e) => setReason(e.target.value)} />
        <Button tone="danger" disabled={!reason?.trim()} busy={isBusy('list')} onClick={async () => { if (coach && reason && await startReject(coach.tenantId, reason)) setReason(null) }}>{t('reject')}</Button>
      </Dialog>
    </>
  )
}
