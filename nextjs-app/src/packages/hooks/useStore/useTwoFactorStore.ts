import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'
import { browserDb } from '@/packages/supabase/client'
import { supaEnrollFactor, supaListFactors, supaRemoveFactor, supaVerifyFactor } from '@/packages/supabase/services/apiAuth'
import { describeError } from '@/packages/utils/errors'
import { unwrap, type AppError } from '@/packages/utils/result'

export type Enrollment = { id: string; qr: string; secret: string }
// Estado local: también se usa fuera del panel, donde no hay store.
export const useTwoFactorStore = () => {
  const router = useRouter()
  const t = useTranslations('settings.twoFactor')
  const common = useTranslations('common.error')
  const [factor, setFactor] = useState<string | null | undefined>(undefined)
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')

  const attempt = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    setIsSaving(true)
    setError('')
    try {
      await action()
      return true
    } catch (raw) {
      const code = (raw as AppError).code
      const found = describeError(raw)
      setError(code === 'mfa_verification_failed' ? t('badCode') : code === 'over_request_rate_limit' ? t('wait') : 'key' in found ? common(found.key) : common('generic'))
      return false
    } finally {
      setIsSaving(false)
    }
  }, [t, common])

  const startLoad = useCallback(() => attempt(async () => { setFactor(unwrap(await supaListFactors(browserDb())).totp[0]?.id ?? null) }), [attempt])
  const startEnroll = () => attempt(async () => {
    const db = browserDb()
    // Un intento que se dejó a medias estorba al siguiente.
    for (const old of unwrap(await supaListFactors(db)).all.filter((f) => f.status === 'unverified')) unwrap(await supaRemoveFactor(db, old.id))
    const made = unwrap(await supaEnrollFactor(db))
    setEnrollment({ id: made.id, qr: made.totp.qr_code, secret: made.totp.secret })
  })
  const startVerify = (factorId: string, code: string, next?: string) => attempt(async () => {
    unwrap(await supaVerifyFactor(browserDb(), factorId, code))
    setFactor(factorId)
    setEnrollment(null)
    if (next) router.replace(next)
    router.refresh()
  })
  const startRemove = () => attempt(async () => {
    if (factor) unwrap(await supaRemoveFactor(browserDb(), factor))
    setFactor(null)
    router.refresh()
  })
  return { factor, enrollment, isSaving, error, startLoad, startEnroll, startVerify, startRemove, cancel: () => { setEnrollment(null); setError('') } }
}
