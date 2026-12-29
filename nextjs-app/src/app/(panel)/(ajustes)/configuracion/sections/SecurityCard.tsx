'use client'

import { useTranslations } from 'next-intl'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { TwoFactor } from '@/packages/components/TwoFactor'
import { Button } from '@/packages/ui/Button'
import { Card } from '@/packages/ui/Layout'

export const SecurityCard = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.security')
  const row = (key: 'password' | 'others', action: () => void) => (
    <div className="flex flex-wrap items-center gap-3 border-t border-surface pt-4"><div className="min-w-0 flex-1 basis-60"><strong>{t(`${key}.title`)}</strong><p className="text-[14px] leading-5 text-mute">{t(`${key}.text`)}</p></div><Button small tone="quiet" busy={store.isBusy(key)} onClick={action}>{t(`${key}.action`)}</Button></div>
  )
  return <Card title={t('title')} note={t('note')}><div className="flex flex-col gap-4 pt-1"><TwoFactor />{row('password', store.startPasswordMail)}{row('others', store.startCloseOthers)}</div></Card>
}
