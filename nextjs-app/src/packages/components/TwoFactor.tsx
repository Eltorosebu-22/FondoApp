'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { useTwoFactorStore } from '@/packages/hooks/useStore/useTwoFactorStore'
import { Button } from '@/packages/ui/Button'
import { ConfirmDialog, Dialog } from '@/packages/ui/Dialog'
import { Badge } from '@/packages/ui/Layout'
import { CodeField } from './CodeField'

export const TwoFactor = () => {
  const t = useTranslations('settings.twoFactor')
  const { factor, enrollment, isSaving, error, startLoad, startEnroll, startVerify, startRemove, cancel } = useTwoFactorStore()
  const [code, setCode] = useState('')
  const [removing, setRemoving] = useState(false)
  useEffect(() => { void Promise.resolve().then(startLoad) }, [startLoad])
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1 basis-60"><strong>{t('title')}</strong> {factor && <Badge tone="ok">{t('on')}</Badge>}<p className="text-[14px] leading-5 text-mute">{t('text')}</p>{error && !enrollment && <p role="alert" className="text-[14px] text-err-ink"><strong>Error:</strong> {error}</p>}</div>
      {factor ? <Button small tone="quiet" busy={isSaving} onClick={() => setRemoving(true)}>{t('remove')}</Button> : <Button small tone="outline" busy={isSaving || factor === undefined} onClick={() => { setCode(''); void startEnroll() }}>{t('add')}</Button>}
      <Dialog open={enrollment !== null} onClose={cancel} title={t('setup')}>
        {enrollment && (
          <form onSubmit={(e) => { e.preventDefault(); void startVerify(enrollment.id, code) }} className="flex flex-col gap-4">
            <p>{t('scan')}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- es un data: que da Supabase */}
            <img src={enrollment.qr} alt={t('qr')} width={200} height={200} className="mx-auto rounded-2xl bg-white p-2" />
            <p className="text-[14px] text-mute">{t('manual')} <code className="font-semibold break-all text-ink select-all">{enrollment.secret}</code></p>
            <CodeField value={code} error={error} onCode={setCode} />
            <Button type="submit" busy={isSaving} disabled={code.length !== 6}>{t('confirm')}</Button>
          </form>
        )}
      </Dialog>
      <ConfirmDialog open={removing} onClose={() => setRemoving(false)} title={t('removeTitle')} text={t('removeText')} confirm={t('remove')} busy={isSaving} onConfirm={async () => { await startRemove(); setRemoving(false) }} />
    </div>
  )
}
