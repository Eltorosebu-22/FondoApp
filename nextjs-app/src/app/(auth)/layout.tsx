import Link from 'next/link'
import { texts } from '@/packages/i18n/server'
import { Logo } from '@/packages/ui/NavIcon'

const AuthLayout = ({ children }: LayoutProps<'/'>) => (
  <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
    <aside className="relative hidden overflow-hidden bg-night p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <Link href="/" className="on-night relative z-1 self-start"><Logo onDark /></Link>
      <svg aria-hidden="true" viewBox="0 0 112 92" className="absolute -right-24 -bottom-10 w-[78%]"><path d="M56 0L74 30H38Z" fill="#FFD21F" /><path d="M33.500 38H78.500L112 92H0Z" fill="#1B3FC4" /></svg>
      <p className="wide relative max-w-[14ch] self-start text-[40px] leading-[42px]">{texts('auth')('tagline')}</p>
      <span />
    </aside>
    <main className="flex flex-col justify-center gap-6 px-5 py-10 sm:px-12"><div className="mx-auto flex w-full max-w-[440px] flex-col gap-6"><Link href="/" className="flex min-h-11 items-center self-start lg:hidden"><Logo /></Link>{children}</div></main>
  </div>
)
export default AuthLayout
