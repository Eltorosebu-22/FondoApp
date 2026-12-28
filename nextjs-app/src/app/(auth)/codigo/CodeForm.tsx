'use client'

import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { CodeField } from '@/packages/components/CodeField'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { useTwoFactorStore } from '@/packages/hooks/useStore/useTwoFactorStore'
import { Button } from '@/packages/ui/Button'
import { ownPath } from '@/packages/utils/navigation'

export const CodeForm = () => {
  const t = useTranslations('auth')
  const next = ownPath(useSearchParams().get('volver'))
  const { factor, isSaving, error, startLoad, startVerify } = useTwoFactorStore()
  const auth = useAuthStore()
  const [code, setCode] = useState('')
  useEffect(() => { void Promise.resolve().then(startLoad) }, [startLoad])
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (factor) void startVerify(factor, code, next) }} className="flex flex-col gap-5">
      <h1 className="text-[34px] leading-9">{t('code.title')}</h1><p className="text-mute">{t('code.text')}</p>
      <CodeField value={code} error={error} onCode={setCode} />
      <Button type="submit" busy={isSaving} disabled={!factor || code.length !== 6}>{t('login.submit')}</Button>
      <Button tone="quiet" busy={auth.isSaving} onClick={() => auth.startLogout()}>{t('download.logout')}</Button>
    </form>
  )
}
