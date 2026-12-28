import Link from 'next/link'
import { texts } from '@/packages/i18n/server'
import { adminContext } from '@/packages/supabase/server'

// Solo para quien además es coach.
export const PanelLink = async () => {
  const { isCoach } = await adminContext()
  return isCoach && <Link href="/inicio" className="inline-flex min-h-11 items-center px-2 font-semibold">{texts('admin')('panel')}</Link>
}
