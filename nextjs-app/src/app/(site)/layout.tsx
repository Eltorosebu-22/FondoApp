import { texts } from '@/packages/i18n/server'
import { SiteFooter } from './components/SiteFooter'

const SiteLayout = ({ children }: LayoutProps<'/'>) => (
  <div className="site flex min-h-dvh flex-col">
    <a href="#contenido" className="sr-only z-10 rounded-full bg-now px-5 py-3 font-bold text-night focus:not-sr-only focus:fixed focus:top-3 focus:left-3">{texts('landing')('nav.skip')}</a>
    {children}
    <SiteFooter />
  </div>
)
export default SiteLayout
