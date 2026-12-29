import Link from 'next/link'
import { texts } from '@/packages/i18n/server'
import { ButtonLink } from '@/packages/ui/Button'
import { Logo } from '@/packages/ui/NavIcon'
import { SiteMenu } from './SiteMenu'

export const SiteHeader = () => {
  const t = texts('landing')
  const links = [
    { href: '/#coaches', label: t('nav.coaches') },
    { href: '/#atletas', label: t('nav.athletes') },
    { href: '/#precios', label: t('nav.prices') },
  ]
  return (
    <header className="relative z-1 mx-auto flex w-full max-w-[1280px] items-center justify-between px-5 py-5 lg:py-[26px]">
      <Link href="/" className="flex min-h-11 items-center"><Logo onDark /></Link>
      <nav aria-label={t('nav.label')} className="hidden items-center gap-8 lg:flex">
        {links.map((link) => <Link key={link.href} href={link.href} className="flex min-h-11 items-center font-bold underline-offset-4 hover:underline">{link.label}</Link>)}
        <ButtonLink href="/entrar" prefetch={false} tone="onColor">{t('nav.login')}</ButtonLink>
        <ButtonLink href="/crear-cuenta" prefetch={false} tone="now">{t('nav.signup')}</ButtonLink>
      </nav>
      <SiteMenu links={links} />
    </header>
  )
}
