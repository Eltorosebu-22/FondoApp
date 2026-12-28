'use client'

import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import { messages } from './messages'

// Un solo idioma en el MVP (ADR-022). Las fechas usan siempre la zona del coach, no esta.
export const I18nProvider = ({ children }: { children: ReactNode }) => (
  <NextIntlClientProvider locale="es-MX" timeZone="America/Mexico_City" messages={messages}>
    {children}
  </NextIntlClientProvider>
)
