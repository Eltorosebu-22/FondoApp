'use client'

import { useTranslations } from 'next-intl'
import { TextField } from '@/packages/ui/Field'

export const CodeField = ({ value, error, onCode }: { value: string; error?: string; onCode: (code: string) => void }) => {
  const t = useTranslations('settings.twoFactor')
  return <TextField label={t('code')} hint={t('codeHint')} error={error} inputMode="numeric" autoComplete="one-time-code" required value={value} onChange={(e) => onCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="text-center text-[22px] font-bold tracking-[.3em]" />
}
