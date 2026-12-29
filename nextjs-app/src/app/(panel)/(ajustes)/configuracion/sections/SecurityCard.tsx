'use client'

import { useTranslations } from 'next-intl'
import { TwoFactor } from '@/packages/components/TwoFactor'
import type { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import { Button } from '@/packages/ui/Button'
import { Rows, SettingRow } from '@/packages/ui/SettingRow'

export const SecurityCard = ({ store }: { store: ReturnType<typeof useSettingsStore> }) => {
  const t = useTranslations('settings.security')
  const row = (key: 'password' | 'others', action: () => void) => <SettingRow title={t(`${key}.title`)} text={t(`${key}.text`)}><Button small tone="outline" busy={store.isBusy(key)} onClick={action}>{t(`${key}.action`)}</Button></SettingRow>
  return (
    <section className="flex max-w-[640px] flex-col gap-5">
      <div><h2>{t('title')}</h2><p className="text-mute">{t('note')}</p></div>
      <Rows>{row('password', store.startPasswordMail)}<TwoFactor />{row('others', store.startCloseOthers)}</Rows>
    </section>
  )
}
