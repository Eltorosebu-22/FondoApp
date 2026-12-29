'use client'

import { useSettingsStore } from '@/packages/hooks/useStore/useSettingsStore'
import type { SettingsInterface } from '@/packages/types/SettingsInterface'
import { AccountForm } from './sections/AccountForm'
import { ConnectionsForm } from './sections/ConnectionsForm'
import { ContactForm } from './sections/ContactForm'
import type { Section } from './sections/list'
import { NoticesForm } from './sections/NoticesForm'
import { PreferencesForm } from './sections/PreferencesForm'
import { SecurityCard } from './sections/SecurityCard'

export const SettingsClient = ({ initial, section }: { initial: SettingsInterface; section: Section }) => {
  const store = useSettingsStore(initial)
  return (
    <div className="max-w-[720px]">
      {section === 'cuenta' && <AccountForm store={store} />}
      {section === 'contacto' && <ContactForm store={store} />}
      {section === 'avisos' && <NoticesForm initial={initial.notices} />}
      {section === 'preferencias' && <PreferencesForm store={store} />}
      {section === 'seguridad' && <SecurityCard store={store} />}
      {section === 'conexiones' && <ConnectionsForm store={store} />}
    </div>
  )
}
