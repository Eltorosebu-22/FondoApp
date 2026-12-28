import type { Metadata } from 'next'
import { texts } from '@/packages/i18n/server'
import { ButtonLink } from '@/packages/ui/Button'
import { Logo } from '@/packages/ui/NavIcon'

export const metadata: Metadata = { title: texts('common')('notFound.title') }
const NotFound = () => {
  const t = texts('common')
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center"><Logo /><h1 className="text-[34px] leading-9">{t('notFound.title')}</h1><p className="text-mute">{t('notFound.text')}</p><ButtonLink href="/">{t('notFound.go')}</ButtonLink></main>
}
export default NotFound
