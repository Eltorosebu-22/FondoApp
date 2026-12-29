import Link from 'next/link'
import { texts } from '@/packages/i18n/server'
import { Logo } from '@/packages/ui/NavIcon'

export const SiteFooter = () => {
  const t = texts('landing')
  return (
    <footer className="on-night mt-auto border-t border-white/15 bg-night text-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-7 gap-y-3 px-5 py-8">
        <Link href="/" className="flex min-h-11 items-center"><Logo onDark /></Link>
        <nav aria-label={t('footer.label')} className="flex gap-7">
          <Link href="/privacidad" className="flex min-h-11 items-center underline-offset-4 hover:underline">{t('footer.privacy')}</Link>
          <Link href="/terminos" className="flex min-h-11 items-center underline-offset-4 hover:underline">{t('footer.terms')}</Link>
        </nav>
      </div>
    </footer>
  )
}
