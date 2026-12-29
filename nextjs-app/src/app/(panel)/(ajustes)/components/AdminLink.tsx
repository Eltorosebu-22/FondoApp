import Link from 'next/link'
import { texts } from '@/packages/i18n/server'
import { panelContext } from '@/packages/supabase/server'

export const AdminLink = async () => {
  const { isAdmin } = await panelContext()
  return isAdmin && <Link href="/admin" className="flex min-h-12 items-center rounded-full px-5 font-bold whitespace-nowrap text-mute hover:text-ink">{texts('settings')('sections.admin')}</Link>
}
