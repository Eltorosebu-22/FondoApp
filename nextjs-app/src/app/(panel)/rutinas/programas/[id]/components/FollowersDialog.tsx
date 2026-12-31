'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { FollowerInterface } from '@/packages/types/EnrollmentInterface'
import { Button, ButtonLink } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { CheckField, Switch } from '@/packages/ui/Field'

type Props = { open: boolean; followers: FollowerInterface[]; busy: boolean; onClose: () => void; onApply: (ids: string[], replace: boolean) => void }
// El programa cambió y hay quien lo sigue: el coach elige a quién le llega (ADR-078).
export const FollowersDialog = ({ open, followers, busy, onClose, onApply }: Props) => {
  const t = useTranslations('programs.followers')
  const [off, setOff] = useState<string[]>([])
  const [replace, setReplace] = useState(false)
  const chosen = followers.filter((f) => !f.isPaused && !off.includes(f.enrollmentId))
  const adjusted = chosen.reduce((n, f) => n + f.adjusted, 0)
  return (
    <Dialog open={open} onClose={onClose} title={t('title', { count: followers.length })} note={t('note')}
      footer={<><ButtonLink tone="quiet" href="/rutinas/programas">{t('notNow')}</ButtonLink><Button busy={busy} disabled={!chosen.length} onClick={() => onApply(chosen.map((f) => f.enrollmentId), replace && adjusted > 0)}>{t('apply', { count: chosen.length })}</Button></>}>
      <div className="flex max-h-[40dvh] flex-col gap-2 overflow-y-auto">
        {followers.filter((f) => f.isPaused).map((f) => <p key={f.enrollmentId} className="rounded-field bg-off p-4 text-off-ink"><strong>{f.name}</strong><span className="block">{t('paused')}</span></p>)}
        {followers.filter((f) => !f.isPaused).map((f) => <CheckField key={f.enrollmentId} checked={!off.includes(f.enrollmentId)} onCheck={(on) => setOff(on ? off.filter((x) => x !== f.enrollmentId) : [...off, f.enrollmentId])} label={<><strong>{f.name}</strong>{f.adjusted > 0 && <span className="block text-mute">{t('adjusted', { count: f.adjusted })}</span>}</>} />)}
      </div>
      {adjusted > 0 && <Switch label={t('replace')} hint={t(replace ? 'replaceOn' : 'replaceOff')} checked={replace} onToggle={setReplace} />}
      <p className="text-mute">{t('noUndo')}</p>
    </Dialog>
  )
}
