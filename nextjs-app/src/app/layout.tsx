import type { Metadata } from 'next'
import { Archivo } from 'next/font/google'
import { I18nProvider } from '@/packages/i18n/I18nProvider'
import './globals.css'

const archivo = Archivo({ variable: '--font-archivo', subsets: ['latin'], axes: ['wdth'] })

export const metadata: Metadata = {
  title: { default: 'Afondo', template: '%s | Afondo' },
  description: 'Software de entrenamiento',
}

const RootLayout = ({ children }: LayoutProps<'/'>) => (
  <html lang="es-MX" className={`${archivo.variable} h-full antialiased`}>
    <body className="min-h-full font-sans">
      <I18nProvider>{children}</I18nProvider>
    </body>
  </html>
)

export default RootLayout
