'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useRosterStore } from '@/packages/hooks/useStore/useRosterStore'
import type { RosterInterface } from '@/packages/types/RosterInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'

// Aparece cuando bajó de plan y sobran atletas.
export const OverLimit = ({ initial }: { initial: RosterInterface }) => {
  const t = useTranslations('roster.over')
  const { roster, isBusy, startChooseAthletes } = useRosterStore(initial)
  const { max, choiceUntil } = roster.seats
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>(() => roster.athletes.filter((a) => a.status === 'active').map((a) => a.userId))
  const active = roster.athletes.filter((a) => a.status === 'active').length
  if (!max || (active <= max && !choiceUntil)) return null
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-card bg-warn px-6 py-4 text-warn-ink">
      <div className="flex-1 basis-64"><strong>{t('title')}</strong><p>{t('text')}</p></div>
      <Button tone="outline" onClick={() => setOpen(true)}>{t('choose')}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('choose')} note={t('text')} footer={<Button busy={isBusy('choose')} disabled={!picked.length || picked.length > max} onClick={async () => { if (await startChooseAthletes(picked)) setOpen(false) }}>{t('save', { count: `${picked.length}/${max}` })}</Button>}>
        {roster.athletes.map((a) => (
          <label key={a.userId} className="flex min-h-12 items-center gap-3 border-t border-surface text-ink"><input type="checkbox" className="size-5 accent-primary" checked={picked.includes(a.userId)} onChange={() => toggle(a.userId)} />{a.name}</label>
        ))}
      </Dialog>
    </section>
  )
}
