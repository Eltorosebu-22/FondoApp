'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import { TIMEZONES } from '@/packages/constants/timezones'
import { useAuthStore } from '@/packages/hooks/useStore/useAuthStore'
import { Button } from '@/packages/ui/Button'
import { SelectField, TextField } from '@/packages/ui/Field'
import { FormError } from '../components/FormParts'

export const WelcomeForm = () => {
  const t = useTranslations('auth')
  const { isSaving, error, startBecomeCoach } = useAuthStore()
  const [brand, setBrand] = useState('')
  const [timezone, setTimezone] = useState<string>(TIMEZONES[0][0])
  const submit = (e: FormEvent) => { e.preventDefault(); void startBecomeCoach(brand.trim(), timezone) }
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div><h1 className="text-[34px] leading-9">{t('welcome.title')}</h1><p className="pt-2 text-mute">{t('welcome.text')}</p></div>
      <TextField label={t('welcome.brand')} hint={t('welcome.brandHint')} required maxLength={120} autoComplete="organization" value={brand} onChange={(e) => setBrand(e.target.value)} />
      <SelectField label={t('welcome.timezone')} hint={t('welcome.timezoneHint')} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
        {TIMEZONES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </SelectField>
      {error && <FormError>{error}</FormError>}
      <Button type="submit" busy={isSaving}>{t('welcome.submit')}</Button>
      {isSaving && <p role="status" className="text-mute">{t('welcome.preparing')}</p>}
    </form>
  )
}
