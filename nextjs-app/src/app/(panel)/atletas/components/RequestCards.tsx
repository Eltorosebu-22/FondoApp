'use client'

import { useTranslations } from 'next-intl'
import { useRosterStore } from '@/packages/hooks/useStore/useRosterStore'
import type { RosterInterface } from '@/packages/types/RosterInterface'
import { Button } from '@/packages/ui/Button'
import { initials } from '@/packages/utils/text'

export const RequestCards = ({ initial }: { initial: RosterInterface }) => {
  const t = useTranslations('roster.request')
  const { roster, isBusy, startDecideRequest } = useRosterStore(initial)
  return roster.requests.map((r) => (
    <section key={r.id} className="flex flex-wrap items-center gap-4 rounded-card bg-now px-6 py-4 text-night">
      <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-white font-bold text-[#1B3FC4]">{initials(r.name)}</span>
      <div className="min-w-0 flex-1 basis-52"><strong>{t('text', { name: r.name })}</strong>{r.message && <p className="break-words">{r.message}</p>}</div>
      <Button tone="nightOutline" busy={isBusy(r.id)} onClick={() => startDecideRequest(r, false)}>{t('decline')}</Button>
      <Button tone="night" busy={isBusy(r.id)} onClick={() => startDecideRequest(r, true)}>{t('accept')}</Button>
    </section>
  ))
}
