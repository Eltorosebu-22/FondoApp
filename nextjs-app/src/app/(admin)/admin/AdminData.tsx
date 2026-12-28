import { TwoFactor } from '@/packages/components/TwoFactor'
import { texts } from '@/packages/i18n/server'
import { adminContext } from '@/packages/supabase/server'
import { supaReadCoaches } from '@/packages/supabase/services/apiAdmin'
import { Card, PageHeader } from '@/packages/ui/Layout'
import { LoadError } from '@/packages/ui/LoadError'
import { dayOf } from '@/packages/utils/dates'
import { AdminClient } from './AdminClient'

export const AdminData = async () => {
  const { db, isVerified } = await adminContext()
  const t = texts('admin')
  // La base no le abre nada a un admin sin dos pasos.
  if (!isVerified) return <><PageHeader title={t('title')} /><Card title={t('needTwo')} note={t('needTwoText')}><TwoFactor /></Card></>
  const { data } = await supaReadCoaches(db)
  return data ? <AdminClient initial={{ coaches: data, today: dayOf(new Date(), 'America/Mexico_City') }} /> : <LoadError />
}
