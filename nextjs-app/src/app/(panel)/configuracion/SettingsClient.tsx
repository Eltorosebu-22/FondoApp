'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import type { SettingsInterface } from '@/packages/types/SettingsInterface'
import { Button } from '@/packages/ui/Button'
import { PageHeader } from '@/packages/ui/Layout'
import { AccountForm } from './sections/AccountForm'
import { ConnectionsForm } from './sections/ConnectionsForm'
import { ContactForm } from './sections/ContactForm'
import { SECTIONS, type Section } from './sections/list'
import { NoticesForm } from './sections/NoticesForm'
import { PreferencesForm } from './sections/PreferencesForm'
import { SecurityCard } from './sections/SecurityCard'

export const SettingsClient = ({ initial, section, isAdmin }: { initial: SettingsInterface; section: Section; isAdmin: boolean }) => {
  const t = useTranslations('settings')
  const store = useSettingsStore(initial)
  const { isSaving, startLogout } = useAuthStore()
  const link = 'flex min-h-12 items-center rounded-full px-5 font-bold whitespace-nowrap'
  return (
    <>
      <PageHeader title={t('title')} actions={<Button tone="quiet" busy={isSaving} onClick={() => startLogout()}>{t('logout')}</Button>} />
      <div className="grid items-start gap-6 lg:grid-cols-[210px_minmax(0,720px)]">
        <nav aria-label={t('title')} className="flex gap-1 overflow-x-auto lg:flex-col">
          {SECTIONS.map((s) => <Link key={s} href={`/configuracion?seccion=${s}`} aria-current={s === section ? 'page' : undefined} className={`${link} ${s === section ? 'bg-surface text-primary' : 'text-mute hover:text-ink'}`}>{t(`sections.${s}`)}</Link>)}
          <Link href="/plan" className={`${link} text-mute hover:text-ink`}>{t('sections.plan')}</Link>
          {isAdmin && <Link href="/admin" className={`${link} text-mute hover:text-ink`}>{t('sections.admin')}</Link>}
        </nav>
        {section === 'cuenta' && <AccountForm store={store} />}
        {section === 'contacto' && <ContactForm store={store} />}
        {section === 'avisos' && <NoticesForm initial={initial.notices} />}
        {section === 'preferencias' && <PreferencesForm store={store} />}
        {section === 'seguridad' && <SecurityCard store={store} />}
        {section === 'conexiones' && <ConnectionsForm store={store} />}
      </div>
    </>
  )
}
