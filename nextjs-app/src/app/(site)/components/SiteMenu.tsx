'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { ButtonLink } from '@/packages/ui/Button'
import { Icon } from '@/packages/ui/Icon'
import { Logo } from '@/packages/ui/NavIcon'

const pill = 'min-h-12 rounded-full border-2 border-white px-5 font-bold text-white'
export const SiteMenu = ({ links }: { links: { href: string; label: string }[] }) => {
  const t = useTranslations('landing.nav')
  const ref = useRef<HTMLDialogElement>(null)
  const close = () => ref.current?.close()
  return (
    <div className="lg:hidden">
      <button type="button" aria-haspopup="dialog" onClick={() => ref.current?.showModal()} className={pill}>{t('menu')}</button>
      <dialog ref={ref} aria-label={t('menu')} className="on-night h-dvh max-h-none w-full max-w-none bg-night px-5 py-5 text-white">
        <div className="flex min-h-full flex-col">
          <div className="flex items-center justify-between"><Logo onDark /><button type="button" onClick={close} className={pill}>{t('close')}</button></div>
          <nav aria-label={t('label')} className="flex flex-col pt-10">
            {links.map((link) => <Link key={link.href} href={link.href} onClick={close} className="wide flex min-h-[72px] items-center justify-between border-b border-white/20 text-[26px] leading-8">{link.label}<Icon name="right" /></Link>)}
          </nav>
          <div className="mt-auto flex flex-col gap-2.5 pt-10">
            <ButtonLink href="/crear-cuenta" prefetch={false} tone="now" onClick={close}>{t('signup')}</ButtonLink>
            <ButtonLink href="/entrar" prefetch={false} tone="onColor" onClick={close}>{t('login')}</ButtonLink>
          </div>
        </div>
      </dialog>
    </div>
  )
}
