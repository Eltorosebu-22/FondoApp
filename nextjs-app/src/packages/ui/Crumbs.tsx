import Link from 'next/link'
import { useTranslations } from 'next-intl'

// Regreso a la sección de la que cuelga una pantalla.
export const Crumbs = ({ href, parent, current }: { href: string; parent: string; current: string }) => (
  <nav aria-label={useTranslations('common')('path')} className="flex gap-2 text-mute">
    <Link href={href} className="font-semibold text-link underline-offset-4 hover:underline">{parent}</Link><span aria-hidden="true">/</span><span className="truncate">{current}</span>
  </nav>
)
