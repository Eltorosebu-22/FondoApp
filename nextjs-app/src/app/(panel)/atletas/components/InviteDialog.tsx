'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useRosterStore } from '@/packages/hooks/useStore/useRosterStore'
import { useSessionStore } from '@/packages/hooks/useStore/useSessionStore'
import type { RosterInterface } from '@/packages/types/RosterInterface'
import { Button } from '@/packages/ui/Button'
import { ConfirmButton } from '@/packages/ui/ConfirmButton'
import { Dialog } from '@/packages/ui/Dialog'
import { TextField } from '@/packages/ui/Field'
import { dayMonth, dayOf } from '@/packages/utils/dates'

export const InviteDialog = ({ initial, open, onClose }: { initial: RosterInterface; open: boolean; onClose: () => void }) => {
  const t = useTranslations('roster.codes')
  const { timezone } = useSessionStore()
  const { roster, isBusy, notify, startCreateCode, startRevokeCode } = useRosterStore(initial)
  const [label, setLabel] = useState('')
  const full = roster.athletes.filter((a) => a.status === 'active').length >= roster.seats.max

  const create = async () => { if (await startCreateCode(label)) setLabel('') }
  const copy = (code: string) => navigator.clipboard.writeText(code).then(() => notify(t('copied', { code })), () => undefined)

  return (
    <Dialog open={open} onClose={onClose} title={t('title')} note={full ? t('full') : t('text')}>
      {!full && (
        <form onSubmit={(e) => { e.preventDefault(); void create() }} className="flex flex-col gap-3">
          <TextField label={t('label')} hint={t('labelHint')} value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} />
          <Button type="submit" icon="plus" busy={isBusy('code')}>{t('create')}</Button>
        </form>
      )}
      <div>
        <h3 className="pb-2 font-bold">{t('active')}</h3>
        {!roster.codes.length && <p className="text-mute">{t('none')}</p>}
        <ul>
          {roster.codes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 border-t border-surface py-3">
              <div className="min-w-0 flex-1 basis-40"><strong className="font-mono text-[20px] tracking-wider">{c.code.slice(0, 4)}-{c.code.slice(4)}</strong><p className="text-[14px] leading-5 text-mute">{c.label ? `${c.label}. ` : ''}{t('expires', { date: dayMonth(dayOf(c.expiresAt, timezone)) })}</p></div>
              <Button small tone="outline" icon="copy" onClick={() => copy(c.code)}>{t('copy')}</Button>
              <ConfirmButton small label={t('revoke')} title={t('revokeTitle')} text={t('revokeText', { code: `${c.code.slice(0, 4)}-${c.code.slice(4)}` })} busy={isBusy(c.id)} onConfirm={() => startRevokeCode(c.id)} />
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  )
}
