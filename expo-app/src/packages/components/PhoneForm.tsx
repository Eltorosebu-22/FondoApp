import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAccountStore } from '../hooks/useStore/useAccountStore'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Note } from '../ui/Layout'
import { toPhone } from '../utils/phone'

export const PhoneForm = () => {
  const { t } = useTranslation()
  const { plan } = usePlanStore()
  const { isSaving, isSaved, error, startProfile } = useAccountStore()
  const saved = plan?.whatsapp ?? ''
  const [draft, setDraft] = useState<string | null>(null)
  const [isWrong, setIsWrong] = useState(false)
  const text = draft ?? saved
  const save = async () => {
    const whatsapp = toPhone(text)
    setIsWrong(whatsapp === null)
    if (whatsapp !== null && (await startProfile({ whatsapp }))) setDraft(null)
  }
  return (
    <>
      <Field label={t('phone.label')} hint={t('phone.hint')} value={text} onChangeText={setDraft} inputMode="tel" autoComplete="tel" textContentType="telephoneNumber" maxLength={24} />
      {(isWrong || error !== '') && <Note tone="err" text={isWrong ? t('phone.wrong') : error} />}
      {isSaved && draft === null && <Note text={t('account.saved')} />}
      <Button tone="soft" label={t('account.save')} busy={isSaving} disabled={text === saved} onPress={save} />
    </>
  )
}
